import dotenv from "dotenv";
import express from "express";
import type { Request, Response } from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

interface ChatRequestBody {
  messages?: ChatTurn[];
  translation?: "RVR1960" | "NVI" | "LBLA";
  includeHistoricalContext?: boolean;
  includeReferences?: boolean;
}

const TRANSLATION_NAMES: Record<string, string> = {
  RVR1960: "Reina-Valera 1960 (RVR1960)",
  NVI: "Nueva Versión Internacional (NVI)",
  LBLA: "La Biblia de las Américas (LBLA)",
};

const ALLOWED_VOICES = new Set(["Kore", "Zephyr", "Puck", "Charon", "Fenrir"]);
const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/x-m4a",
  "audio/m4a",
  "audio/ogg",
  "audio/wav",
  "audio/x-wav",
  "audio/mp3",
  "audio/mpeg",
  "audio/aac",
]);

// Audio transcription and TTS require v1beta (SDK 3.0+ defaults to v1).
const audioAi: GoogleGenAI | null =
  process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY"
    ? new GoogleGenAI({
        apiKey: process.env.GEMINI_API_KEY,
        apiVersion: "v1beta",
        httpOptions: { headers: { "User-Agent": "aistudio-build" } },
      })
    : null;

function getAudioClient(): GoogleGenAI | null {
  return audioAi;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/#{1,6}\s*/g, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/_([^_]+)_/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/^\s*[-*•]\s+/gm, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 2600);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "12mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // ---- Multi-version Bible proxy (bolls.life — free, cached, HTML-sanitized) ----
  interface BollsTranslationRaw {
    short_name?: string;
    full_name?: string;
    updated?: number;
    ablated?: boolean;
  }

  interface BollsLanguageRaw {
    language?: string;
    translations?: BollsTranslationRaw[];
  }

  interface CachedBibleTranslation {
    shortName: string;
    fullName: string;
    language: string;
    languageGroup: string;
  }

  interface CachedLanguageGroup {
    language: string;
    displayName: string;
    translations: Array<{ shortName: string; fullName: string }>;
  }

  interface CachedTranslationsPayload {
    totalTranslations: number;
    totalLanguages: number;
    groups: CachedLanguageGroup[];
    fetchedAt: number;
  }

  interface BibleVerseItem {
    verse: number;
    text: string;
  }

  const TRANSLATIONS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
  let translationsCache: CachedTranslationsPayload | null = null;
  let translationsAllowlist = new Map<string, CachedBibleTranslation>();
  const chapterCache = new Map<string, { verses: BibleVerseItem[]; at: number }>();
  const searchCache = new Map<
    string,
    {
      results: Array<{
        book: number;
        chapter: number;
        verse: number;
        text: string;
      }>;
      total: number;
      at: number;
    }
  >();

  function setBoundedCache<T>(
    cache: Map<string, T>,
    key: string,
    value: T,
    maxSize: number
  ): void {
    if (cache.has(key)) {
      cache.delete(key);
    } else if (cache.size >= maxSize) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) cache.delete(oldestKey);
    }
    cache.set(key, value);
  }

  function decodeHtmlEntities(input: string): string {
    return input
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&laquo;/gi, "«")
      .replace(/&raquo;/gi, "»")
      .replace(/&mdash;/gi, "—")
      .replace(/&ndash;/gi, "–")
      .replace(/&hellip;/gi, "…")
      .replace(/&#(\d+);/g, (_m, dec) => {
        const code = Number.parseInt(dec, 10);
        return Number.isFinite(code) && code > 0 && code < 0x110000
          ? String.fromCodePoint(code)
          : "";
      })
      .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
        const code = Number.parseInt(hex, 16);
        return Number.isFinite(code) && code > 0 && code < 0x110000
          ? String.fromCodePoint(code)
          : "";
      });
  }

  function sanitizeBibleText(raw: unknown): string {
    if (typeof raw !== "string") return "";
    // Remove Strong's numbers (<S>...</S>) and footnote tags (<f>...</f>) cleanly
    const stripped = raw
      .replace(/<S>[\s\S]*?<\/S>/gi, "")
      .replace(/<f>[\s\S]*?<\/f>/gi, "")
      .replace(/<br\s*\/?>/gi, " ")
      .replace(/<[^>]+>/g, "");
    return decodeHtmlEntities(stripped).replace(/\s{2,}/g, " ").trim();
  }

  function normalizeLanguageLabel(rawLang: string): string {
    if (/espa/i.test(rawLang) || /spanish/i.test(rawLang)) return "Español";
    if (/english/i.test(rawLang)) return "English";
    if (/portug/i.test(rawLang)) return "Português";
    if (/fran/i.test(rawLang) || /french/i.test(rawLang)) return "Français";
    if (/ital/i.test(rawLang)) return "Italiano";
    if (/german|deutsch/i.test(rawLang)) return "Deutsch";
    return rawLang.trim();
  }

  function languageSortRank(displayName: string): number {
    if (displayName === "Español") return 0;
    if (displayName === "English") return 1;
    if (displayName === "Português") return 2;
    if (displayName === "Français") return 3;
    if (displayName === "Italiano") return 4;
    if (displayName === "Deutsch") return 5;
    if (/greek|ελλην/i.test(displayName)) return 6;
    if (/hebrew|עברית/i.test(displayName)) return 7;
    if (/latin/i.test(displayName)) return 8;
    return 100;
  }

  const SPANISH_VERSION_RANK: Record<string, number> = {
    RV1960: 0,
    NTV: 1,
    LBLA: 2,
    PDT: 3,
    BTX3: 4,
    RV2004: 5,
    NTBT: 6,
  };

  async function loadTranslations(): Promise<CachedTranslationsPayload> {
    if (
      translationsCache &&
      Date.now() - translationsCache.fetchedAt < TRANSLATIONS_CACHE_TTL_MS
    ) {
      return translationsCache;
    }

    const response = await fetch(
      "https://bolls.life/static/bolls/app/views/languages.json",
      { signal: AbortSignal.timeout(10000) }
    );
    if (!response.ok) {
      throw new Error(`No se pudo obtener la lista de versiones (${response.status})`);
    }

    const raw = (await response.json()) as BollsLanguageRaw[];
    const allowlist = new Map<string, CachedBibleTranslation>();
    const groups: CachedLanguageGroup[] = [];
    let totalTranslations = 0;

    for (const langEntry of Array.isArray(raw) ? raw : []) {
      const rawLang = typeof langEntry.language === "string" ? langEntry.language : "";
      if (!rawLang) continue;
      const displayName = normalizeLanguageLabel(rawLang);
      const activeItems: Array<{ shortName: string; fullName: string }> = [];

      for (const tr of Array.isArray(langEntry.translations)
        ? langEntry.translations
        : []) {
        if (tr.ablated) continue;
        const shortName = typeof tr.short_name === "string" ? tr.short_name.trim() : "";
        const fullName = typeof tr.full_name === "string" ? tr.full_name.trim() : shortName;
        if (!shortName || !/^[A-Za-z0-9_-]{1,20}$/.test(shortName)) continue;

        activeItems.push({ shortName, fullName });
        allowlist.set(shortName.toUpperCase(), {
          shortName,
          fullName,
          language: rawLang,
          languageGroup: displayName,
        });
        totalTranslations += 1;
      }

      if (activeItems.length === 0) continue;

      if (displayName === "Español") {
        activeItems.sort(
          (a, b) =>
            (SPANISH_VERSION_RANK[a.shortName] ?? 99) -
            (SPANISH_VERSION_RANK[b.shortName] ?? 99)
        );
      } else {
        activeItems.sort((a, b) => a.fullName.localeCompare(b.fullName, "es"));
      }

      groups.push({
        language: rawLang,
        displayName,
        translations: activeItems,
      });
    }

    groups.sort((a, b) => {
      const rankDiff = languageSortRank(a.displayName) - languageSortRank(b.displayName);
      if (rankDiff !== 0) return rankDiff;
      return a.displayName.localeCompare(b.displayName, "es");
    });

    translationsAllowlist = allowlist;
    translationsCache = {
      totalTranslations,
      totalLanguages: groups.length,
      groups,
      fetchedAt: Date.now(),
    };
    return translationsCache;
  }

  async function resolveSafeTranslation(rawCode: unknown): Promise<CachedBibleTranslation | null> {
    if (typeof rawCode !== "string") return null;
    const trimmed = rawCode.trim();
    if (!/^[A-Za-z0-9_-]{1,20}$/.test(trimmed)) return null;
    await loadTranslations();
    // Map common alias RVR1960 -> RV1960
    const normalized =
      trimmed.toUpperCase() === "RVR1960" ? "RV1960" : trimmed.toUpperCase();
    return translationsAllowlist.get(normalized) ?? null;
  }

  async function fetchChapterVerses(
    translationCode: string,
    book: number,
    chapter: number
  ): Promise<BibleVerseItem[]> {
    const cacheKey = `${translationCode}:${book}:${chapter}`;
    const cached = chapterCache.get(cacheKey);
    if (cached && Date.now() - cached.at < TRANSLATIONS_CACHE_TTL_MS) {
      return cached.verses;
    }

    const url = `https://bolls.life/get-text/${encodeURIComponent(
      translationCode
    )}/${book}/${chapter}/`;
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) {
      throw new Error(`No se pudo cargar el capítulo (${response.status})`);
    }

    const data = (await response.json()) as Array<{
      verse?: number;
      text?: string;
    }>;
    const verses: BibleVerseItem[] = Array.isArray(data)
      ? data
          .filter(
            (v) =>
              typeof v.verse === "number" &&
              Number.isFinite(v.verse) &&
              typeof v.text === "string"
          )
          .map((v) => ({
            verse: v.verse as number,
            text: sanitizeBibleText(v.text),
          }))
          .filter((v) => v.text.length > 0)
      : [];

    setBoundedCache(chapterCache, cacheKey, { verses, at: Date.now() }, 300);
    return verses;
  }

  app.get("/api/bible/translations", async (_req: Request, res: Response) => {
    try {
      const data = await loadTranslations();
      res.json({
        totalTranslations: data.totalTranslations,
        totalLanguages: data.totalLanguages,
        groups: data.groups,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error desconocido";
      console.error("Error en /api/bible/translations:", message);
      res.status(502).json({
        error: "No se pudo cargar el catálogo de versiones bíblicas.",
      });
    }
  });

  app.get("/api/bible/chapter", async (req: Request, res: Response) => {
    try {
      const translation = await resolveSafeTranslation(
        req.query.translation ?? "RV1960"
      );
      if (!translation) {
        res.status(400).json({ error: "Versión bíblica no válida o no disponible." });
        return;
      }

      const book = Number.parseInt(String(req.query.book ?? ""), 10);
      const chapter = Number.parseInt(String(req.query.chapter ?? ""), 10);
      if (
        !Number.isFinite(book) ||
        book < 1 ||
        book > 66 ||
        !Number.isFinite(chapter) ||
        chapter < 1 ||
        chapter > 150
      ) {
        res.status(400).json({ error: "Libro o capítulo fuera de rango." });
        return;
      }

      const verses = await fetchChapterVerses(
        translation.shortName,
        book,
        chapter
      );
      res.json({
        translation: translation.shortName,
        translationName: translation.fullName,
        languageGroup: translation.languageGroup,
        book,
        chapter,
        verses,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error desconocido";
      console.error("Error en /api/bible/chapter:", message);
      res.status(502).json({
        error: "No se pudo cargar el capítulo solicitado. Inténtalo nuevamente.",
      });
    }
  });

  app.get("/api/bible/search", async (req: Request, res: Response) => {
    try {
      const translation = await resolveSafeTranslation(
        req.query.translation ?? "RV1960"
      );
      if (!translation) {
        res.status(400).json({ error: "Versión bíblica no válida o no disponible." });
        return;
      }

      const query = String(req.query.q ?? "").trim();
      if (query.length < 2 || query.length > 100) {
        res.status(400).json({
          error: "Escribe al menos 2 caracteres para buscar en la Biblia.",
        });
        return;
      }

      const rawLimit = Number.parseInt(String(req.query.limit ?? "30"), 10);
      const limit = Number.isFinite(rawLimit)
        ? Math.min(Math.max(rawLimit, 1), 60)
        : 30;

      const cacheKey = `${translation.shortName}:${query.toLowerCase()}:${limit}`;
      const cached = searchCache.get(cacheKey);
      if (cached && Date.now() - cached.at < 60 * 60 * 1000) {
        res.json({
          translation: translation.shortName,
          translationName: translation.fullName,
          query,
          total: cached.total,
          results: cached.results,
        });
        return;
      }

      const url = `https://bolls.life/v2/find/${encodeURIComponent(
        translation.shortName
      )}?search=${encodeURIComponent(query)}&limit=${limit}`;
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) {
        throw new Error(`Error al buscar (${response.status})`);
      }

      const data = (await response.json()) as {
        results?: Array<{
          book?: number;
          chapter?: number;
          verse?: number;
          text?: string;
        }>;
        total?: number;
      };

      const results = Array.isArray(data.results)
        ? data.results
            .filter(
              (r) =>
                typeof r.book === "number" &&
                typeof r.chapter === "number" &&
                typeof r.verse === "number" &&
                typeof r.text === "string"
            )
            .map((r) => ({
              book: r.book as number,
              chapter: r.chapter as number,
              verse: r.verse as number,
              text: sanitizeBibleText(r.text),
            }))
            .filter((r) => r.text.length > 0)
        : [];

      const total =
        typeof data.total === "number" && Number.isFinite(data.total)
          ? data.total
          : results.length;

      setBoundedCache(
        searchCache,
        cacheKey,
        { results, total, at: Date.now() },
        150
      );

      res.json({
        translation: translation.shortName,
        translationName: translation.fullName,
        query,
        total,
        results,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error desconocido";
      console.error("Error en /api/bible/search:", message);
      res.status(502).json({
        error: "No se pudo completar la búsqueda bíblica. Inténtalo de nuevo.",
      });
    }
  });

  app.post("/api/bible/compare", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        translations?: unknown[];
        book?: number;
        chapter?: number;
        verseStart?: number;
        verseEnd?: number;
      };

      const book = Number(body.book);
      const chapter = Number(body.chapter);
      const verseStart = Number(body.verseStart);
      const rawEnd = body.verseEnd !== undefined ? Number(body.verseEnd) : verseStart;
      const verseEnd = Math.min(Math.max(rawEnd, verseStart), verseStart + 15);

      if (
        !Number.isInteger(book) ||
        book < 1 ||
        book > 66 ||
        !Number.isInteger(chapter) ||
        chapter < 1 ||
        chapter > 150 ||
        !Number.isInteger(verseStart) ||
        verseStart < 1
      ) {
        res.status(400).json({ error: "Referencia bíblica no válida." });
        return;
      }

      const requested = Array.isArray(body.translations)
        ? body.translations.slice(0, 14)
        : [];

      if (requested.length === 0) {
        res.status(400).json({ error: "Selecciona al menos una versión." });
        return;
      }

      const resolvedList: CachedBibleTranslation[] = [];
      const seen = new Set<string>();
      for (const code of requested) {
        const info = await resolveSafeTranslation(code);
        if (info && !seen.has(info.shortName)) {
          seen.add(info.shortName);
          resolvedList.push(info);
        }
      }

      if (resolvedList.length === 0) {
        res.status(400).json({ error: "Ninguna versión solicitada está disponible." });
        return;
      }

      const settled = await Promise.allSettled(
        resolvedList.map(async (tr) => {
          const chapterVerses = await fetchChapterVerses(
            tr.shortName,
            book,
            chapter
          );
          const matched = chapterVerses.filter(
            (v) => v.verse >= verseStart && v.verse <= verseEnd
          );
          return {
            translation: tr.shortName,
            fullName: tr.fullName,
            languageGroup: tr.languageGroup,
            verses: matched,
          };
        })
      );

      const items = settled
        .map((result, idx) => {
          if (result.status === "fulfilled") {
            return { ...result.value, available: result.value.verses.length > 0 };
          }
          const tr = resolvedList[idx];
          return {
            translation: tr.shortName,
            fullName: tr.fullName,
            languageGroup: tr.languageGroup,
            verses: [],
            available: false,
          };
        });

      res.json({
        book,
        chapter,
        verseStart,
        verseEnd,
        items,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error desconocido";
      console.error("Error en /api/bible/compare:", message);
      res.status(502).json({
        error: "No se pudieron comparar las versiones en este momento.",
      });
    }
  });

  app.post("/api/chat", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as ChatRequestBody;
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const validMessages = messages.filter(
        (m): m is ChatTurn =>
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          m.content.trim().length > 0
      );

      if (validMessages.length === 0) {
        res.status(400).json({
          error: "Escribe una consulta para iniciar la conversación.",
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            "El servicio de chat no tiene configurada la clave de Gemini en el servidor (Settings > Secrets).",
        });
        return;
      }

      const translation = body.translation && TRANSLATION_NAMES[body.translation]
        ? body.translation
        : "RVR1960";
      const includeHistorical = body.includeHistoricalContext !== false;
      const includeRefs = body.includeReferences !== false;

      const systemInstruction = [
        "Eres FactosdeJesús, un guía de estudio histórico, arqueológico y devocional sobre la vida, enseñanzas y contexto de Jesús de Nazaret.",
        "Responde siempre en español claro, cálido, respetuoso y conciso (2 a 3 párrafos breves por defecto, salvo que el lector pida profundizar), combinando rigor histórico del siglo I (Judea y Galilea, idioma arameo, fuentes bíblicas y hallazgos arqueológicos verificados) con claridad espiritual.",
        `Cuando cites pasajes bíblicos, utiliza preferentemente el estilo y texto de la traducción ${TRANSLATION_NAMES[translation]}.`,
        includeHistorical
          ? "Incluye cuando sea pertinente un apartado breve titulado 'Contexto histórico' con detalles culturales, geográficos o arqueológicos del siglo I."
          : "Mantén la respuesta centrada directamente en la pregunta sin extenderte en notas arqueológicas adicionales.",
        includeRefs
          ? "Incluye referencias bíblicas exactas (libro, capítulo y versículo, por ejemplo: Mateo 5:3-10) al final o integradas con naturalidad."
          : "Menciona los pasajes de forma narrativa sin recargar con múltiples citas numeradas.",
        "No inventes datos arqueológicos ni atribuyas versículos inexistentes. Evita rodeos innecesarios y jerga técnica artificial.",
      ].join(" ");

      const latestUserMessage = validMessages[validMessages.length - 1];
      const priorTurns = validMessages.slice(0, -1).slice(-8);

      const promptInput =
        priorTurns.length === 0
          ? latestUserMessage.content.trim()
          : [
              "Contexto previo de la conversación:",
              ...priorTurns.map((turn) =>
                turn.role === "user"
                  ? `Lector: ${turn.content.trim()}`
                  : `FactosdeJesús: ${turn.content.trim()}`
              ),
              "",
              `Nueva pregunta del lector: ${latestUserMessage.content.trim()}`,
            ].join("\n");

      const wantsStream =
        Boolean((body as { stream?: boolean }).stream) ||
        req.headers.accept?.includes("text/event-stream");

      if (wantsStream) {
        const stream = await ai.interactions.create({
          model: "gemini-3.5-flash-lite",
          input: promptInput,
          system_instruction: systemInstruction,
          generation_config: {
            thinking_level: "minimal",
          },
          stream: true,
          store: false,
        });

        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.flushHeaders?.();

        let hasOutput = false;
        try {
          for await (const event of stream) {
            if (
              event.event_type === "step.delta" &&
              event.delta?.type === "text" &&
              event.delta.text
            ) {
              hasOutput = true;
              res.write(
                `data: ${JSON.stringify({ delta: event.delta.text })}\n\n`
              );
            }
          }
          if (!hasOutput) {
            res.write(
              `data: ${JSON.stringify({
                error:
                  "No se pudo generar una respuesta en este momento. Inténtalo de nuevo.",
              })}\n\n`
            );
          } else {
            res.write(
              `data: ${JSON.stringify({ done: true, translation })}\n\n`
            );
          }
        } catch (streamErr: unknown) {
          const streamMsg =
            streamErr instanceof Error
              ? streamErr.message
              : "Error al recibir la respuesta.";
          console.error("Error en stream /api/chat:", streamMsg);
          res.write(
            `data: ${JSON.stringify({
              error:
                "Ocurrió un error al consultar FactosdeJesús. Inténtalo nuevamente.",
            })}\n\n`
          );
        }
        res.end();
        return;
      }

      const interaction = await ai.interactions.create({
        model: "gemini-3.5-flash-lite",
        input: promptInput,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: "minimal",
        },
        store: false,
      });

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: "No se pudo generar una respuesta en este momento. Inténtalo de nuevo.",
        });
        return;
      }

      res.json({ reply, translation });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error desconocido";
      const bodyDetail =
        typeof (err as { body?: unknown })?.body === "string"
          ? (err as { body: string }).body
          : "";
      const combined = `${message} ${bodyDetail}`;
      console.error("Error en /api/chat:", message, bodyDetail);

      if (combined.includes("429") || combined.includes("RESOURCE_EXHAUSTED")) {
        res.status(429).json({
          error:
            "Se alcanzó temporalmente el límite de consultas. Espera unos segundos e inténtalo de nuevo.",
        });
        return;
      }

      if (
        combined.includes("403") ||
        combined.includes("PERMISSION_DENIED") ||
        combined.includes("API_KEY_INVALID")
      ) {
        res.status(403).json({
          error:
            "Verifica la clave de Gemini en el panel Settings > Secrets de AI Studio.",
        });
        return;
      }

      res.status(500).json({
        error: "Ocurrió un error al consultar FactosdeJesús. Inténtalo nuevamente.",
      });
    }
  });

  app.post("/api/transcribe", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as { audio?: string; mimeType?: string };
      const audio = typeof body.audio === "string" ? body.audio.trim() : "";
      const rawMime =
        typeof body.mimeType === "string" ? body.mimeType.trim().toLowerCase() : "";
      const baseMime = rawMime.split(";")[0]?.trim() || "audio/webm";
      const safeMime = ALLOWED_AUDIO_MIMES.has(baseMime) ? baseMime : "audio/webm";

      if (!audio || audio.length < 32) {
        res.status(400).json({
          error: "No se detectó audio para transcribir. Intenta hablar un poco más cerca del micrófono.",
        });
        return;
      }

      const client = getAudioClient();
      if (!client) {
        res.status(503).json({
          error:
            "El servicio de voz no tiene configurada la clave de Gemini en el servidor.",
        });
        return;
      }

      const interaction = await client.interactions.create(
        {
          model: "gemini-3.5-transcribe",
          input: [
            {
              type: "audio",
              data: audio,
              mime_type: safeMime,
            },
            {
              type: "text",
              text: "Transcribe exactamente lo que dice la persona en este audio en español. Devuelve solo el texto transcrito, sin comillas ni comentarios. Si no se escucha voz clara o es solo silencio, devuelve vacío.",
            },
          ],
          store: false,
        },
        { retries: { strategy: "none" }, timeout_ms: 12000 }
      );

      const text = interaction.output_text?.trim() ?? "";
      res.json({ text });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error desconocido";
      const bodyDetail =
        typeof (err as { body?: unknown })?.body === "string"
          ? (err as { body: string }).body
          : "";
      const combined = `${message} ${bodyDetail}`;
      console.error("Error en /api/transcribe:", message);

      if (
        combined.includes("429") ||
        combined.includes("RESOURCE_EXHAUSTED") ||
        combined.includes("too_many_requests")
      ) {
        res.status(429).json({
          error:
            "Se alcanzó el límite temporal de transcripción de Gemini en el plan gratuito.",
          code: "RATE_LIMIT",
        });
        return;
      }

      res.status(500).json({
        error: "No se pudo transcribir el audio. Inténtalo nuevamente.",
      });
    }
  });

  app.post("/api/tts", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        text?: string;
        voice?: string;
        stream?: boolean;
      };
      const cleanedText =
        typeof body.text === "string" ? cleanTextForSpeech(body.text) : "";

      if (!cleanedText) {
        res.status(400).json({ error: "No hay texto para leer en voz alta." });
        return;
      }

      const client = getAudioClient();
      if (!client) {
        res.status(503).json({
          error:
            "El servicio de voz no tiene configurada la clave de Gemini en el servidor.",
        });
        return;
      }

      const requestedVoice = typeof body.voice === "string" ? body.voice.trim() : "Kore";
      const voice = ALLOWED_VOICES.has(requestedVoice) ? requestedVoice : "Kore";
      const wantsStream = body.stream !== false;

      if (wantsStream) {
        const stream = await client.interactions.create(
          {
            model: "gemini-3.8-flash-lite-tts",
            input: [
              {
                type: "text",
                text: cleanedText,
                annotations: [
                  {
                    type: "speech_metadata",
                    style: "Voz cálida, serena, clara y natural en español, como un guía de estudio amable.",
                  },
                ],
              },
            ],
            response_format: { type: "audio" },
            generation_config: {
              speech_config: [{ language: "es-ES", voice }],
            },
            stream: true,
            store: false,
          },
          { retries: { strategy: "none" }, timeout_ms: 8000 }
        );

        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.flushHeaders?.();

        let hasAudio = false;
        try {
          for await (const event of stream) {
            if (
              event.event_type === "step.delta" &&
              event.delta?.type === "audio" &&
              event.delta.data
            ) {
              hasAudio = true;
              res.write(`data: ${JSON.stringify({ audio: event.delta.data })}\n\n`);
            }
          }
          if (!hasAudio) {
            res.write(
              `data: ${JSON.stringify({
                error: "No se pudo generar la voz en este momento.",
              })}\n\n`
            );
          } else {
            res.write(`data: ${JSON.stringify({ done: true, sampleRate: 24000 })}\n\n`);
          }
        } catch (streamErr: unknown) {
          const streamMsg =
            streamErr instanceof Error ? streamErr.message : "Error de audio";
          console.error("Error en stream /api/tts:", streamMsg);
          res.write(
            `data: ${JSON.stringify({
              error: "Se interrumpió la generación de voz.",
            })}\n\n`
          );
        }
        res.end();
        return;
      }

      const interaction = await client.interactions.create(
        {
          model: "gemini-3.8-flash-lite-tts",
          input: [
            {
              type: "text",
              text: cleanedText,
              annotations: [
                {
                  type: "speech_metadata",
                  style: "Voz cálida, serena, clara y natural en español.",
                },
              ],
            },
          ],
          response_format: { type: "audio" },
          generation_config: {
            speech_config: [{ language: "es-ES", voice }],
          },
          store: false,
        },
        { retries: { strategy: "none" }, timeout_ms: 10000 }
      );

      const audio = interaction.output_audio;
      if (!audio?.data) {
        res.status(502).json({ error: "No se pudo generar el audio." });
        return;
      }

      res.json({ audio: audio.data, mimeType: audio.mime_type || "audio/wav" });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error desconocido";
      const bodyDetail =
        typeof (err as { body?: unknown })?.body === "string"
          ? (err as { body: string }).body
          : "";
      const combined = `${message} ${bodyDetail}`;
      console.error("Error en /api/tts:", message);

      if (
        combined.includes("429") ||
        combined.includes("RESOURCE_EXHAUSTED") ||
        combined.includes("too_many_requests")
      ) {
        res.status(429).json({
          error:
            "Se alcanzó el límite gratuito de voz de Gemini (10/día). Se usará la voz de tu dispositivo.",
          code: "RATE_LIMIT",
        });
        return;
      }

      res.status(500).json({
        error: "No se pudo generar la voz en este momento. Inténtalo nuevamente.",
      });
    }
  });

  app.post("/api/enhance-image-prompt", async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        prompt?: string;
        stylePrompt?: string;
      };
      const rawPrompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      const stylePrompt =
        typeof body.stylePrompt === "string" ? body.stylePrompt.trim() : "";

      if (!rawPrompt) {
        res.status(400).json({ error: "Escribe qué imagen deseas crear." });
        return;
      }

      const fallbackPrompt = [rawPrompt, stylePrompt].filter(Boolean).join(", ");
      const ai = getGeminiClient();
      if (!ai) {
        res.json({ enhancedPrompt: fallbackPrompt, enhanced: false });
        return;
      }

      const interaction = await ai.interactions.create(
        {
          model: "gemini-3.5-flash-lite",
          input: `User idea (Spanish): "${rawPrompt}".\nRequested visual style: "${stylePrompt}".\n\nConvert this into a single vivid, historically authentic English image-generation prompt (max 55 words). Focus on natural lighting, textures, accurate first-century architecture/nature when biblical, composition, and the requested style. Do NOT add quotes, markdown, labels, or explanations—return only the prompt text.`,
          generation_config: {
            thinking_level: "minimal",
          },
          store: false,
        },
        { retries: { strategy: "none" }, timeout_ms: 6000 }
      );

      const enhanced = interaction.output_text?.trim().replace(/^["']|["']$/g, "");
      if (!enhanced) {
        res.json({ enhancedPrompt: fallbackPrompt, enhanced: false });
        return;
      }

      res.json({ enhancedPrompt: enhanced, enhanced: true });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Error desconocido";
      console.error("Error en /api/enhance-image-prompt:", message);
      const body = (req.body ?? {}) as {
        prompt?: string;
        stylePrompt?: string;
      };
      const fallback = [
        typeof body.prompt === "string" ? body.prompt.trim() : "",
        typeof body.stylePrompt === "string" ? body.stylePrompt.trim() : "",
      ]
        .filter(Boolean)
        .join(", ");
      res.json({ enhancedPrompt: fallback, enhanced: false });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*splat}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`FactosdeJesús server running at http://localhost:${PORT}`);
  });
}

startServer();
