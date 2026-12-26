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

  // ---- Multi-version Bible proxy (bolls.life + bible.helloao.org + getbible.net) ----
  type BibleProvider = "bolls" | "helloao" | "getbible";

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
    provider: BibleProvider;
    providerId: string;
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

  // Canonical Protestant 66-book USFM IDs for bible.helloao.org
  const USFM_BOOK_IDS: Record<number, string> = {
    1: "GEN", 2: "EXO", 3: "LEV", 4: "NUM", 5: "DEU",
    6: "JOS", 7: "JDG", 8: "RUT", 9: "1SA", 10: "2SA",
    11: "1KI", 12: "2KI", 13: "1CH", 14: "2CH", 15: "EZR",
    16: "NEH", 17: "EST", 18: "JOB", 19: "PSA", 20: "PRO",
    21: "ECC", 22: "SNG", 23: "ISA", 24: "JER", 25: "LAM",
    26: "EZK", 27: "DAN", 28: "HOS", 29: "JOL", 30: "AMO",
    31: "OBA", 32: "JON", 33: "MIC", 34: "NAM", 35: "HAB",
    36: "ZEP", 37: "HAG", 38: "ZEC", 39: "MAL",
    40: "MAT", 41: "MRK", 42: "LUK", 43: "JHN", 44: "ACT",
    45: "ROM", 46: "1CO", 47: "2CO", 48: "GAL", 49: "EPH",
    50: "PHP", 51: "COL", 52: "1TH", 53: "2TH", 54: "1TI",
    55: "2TI", 56: "TIT", 57: "PHM", 58: "HEB", 59: "JAS",
    60: "1PE", 61: "2PE", 62: "1JN", 63: "2JN", 64: "3JN",
    65: "JUD", 66: "REV",
  };

  // Curated open/free Spanish & classical editions from bible.helloao.org & getbible.net
  const EXTRA_BIBLE_EDITIONS: CachedBibleTranslation[] = [
    // Spanish (bible.helloao.org — complete 66 books)
    {
      shortName: "ONBV",
      fullName: "Biblica® Open Nueva Biblia Viva, 2008",
      language: "Spanish Español",
      languageGroup: "Español",
      provider: "helloao",
      providerId: "spa_onbv",
    },
    {
      shortName: "R09",
      fullName: "Santa Biblia Reina-Valera 1909",
      language: "Spanish Español",
      languageGroup: "Español",
      provider: "helloao",
      providerId: "spa_r09",
    },
    {
      shortName: "V2P",
      fullName: "Santa Biblia Valera 1602 Purificada",
      language: "Spanish Español",
      languageGroup: "Español",
      provider: "helloao",
      providerId: "spa_v2p",
    },
    {
      shortName: "RVG",
      fullName: "Santa Biblia Reina Valera Gómez",
      language: "Spanish Español",
      languageGroup: "Español",
      provider: "helloao",
      providerId: "spa_rvg",
    },
    {
      shortName: "BES",
      fullName: "La Biblia en Español Sencillo 2026",
      language: "Spanish Español",
      languageGroup: "Español",
      provider: "helloao",
      providerId: "spa_bes",
    },
    {
      shortName: "VBL",
      fullName: "Versión Biblia Libre",
      language: "Spanish Español",
      languageGroup: "Español",
      provider: "helloao",
      providerId: "spa_vbl",
    },
    {
      shortName: "BLL",
      fullName: "Santa Biblia Libre Latinoamericano",
      language: "Spanish Español",
      languageGroup: "Español",
      provider: "helloao",
      providerId: "spa_bll",
    },
    {
      shortName: "BLM",
      fullName: "Santa Biblia Libre para el Mundo",
      language: "Spanish Español",
      languageGroup: "Español",
      provider: "helloao",
      providerId: "spa_blm",
    },
    {
      shortName: "PDTI",
      fullName: "Palabra de Dios para Ti",
      language: "Spanish Español",
      languageGroup: "Español",
      provider: "helloao",
      providerId: "spa_pdt",
    },
    // Spanish historical (getbible.net)
    {
      shortName: "SSE1569",
      fullName: "Sagradas Escrituras 1569 (Biblia del Oso)",
      language: "Spanish Español",
      languageGroup: "Español",
      provider: "getbible",
      providerId: "sse",
    },
    {
      shortName: "RV1858",
      fullName: "Reina-Valera Nuevo Testamento 1858",
      language: "Spanish Español",
      languageGroup: "Español",
      provider: "getbible",
      providerId: "rv1858",
    },
    // Original & classical texts (getbible.net)
    {
      shortName: "VULG",
      fullName: "Vulgata Clementina (Latín)",
      language: "Latin",
      languageGroup: "Latin",
      provider: "getbible",
      providerId: "vulgate",
    },
    {
      shortName: "LXXG",
      fullName: "Septuaginta Griega (AT)",
      language: "Greek Ελληνικά",
      languageGroup: "Greek Ελληνικά",
      provider: "getbible",
      providerId: "lxx",
    },
    {
      shortName: "WHG",
      fullName: "Westcott-Hort Greek NT",
      language: "Greek Ελληνικά",
      languageGroup: "Greek Ελληνικά",
      provider: "getbible",
      providerId: "westcotthort",
    },
    {
      shortName: "WLC",
      fullName: "Westminster Leningrad Codex (Hebreo AT)",
      language: "Hebrew עברית",
      languageGroup: "Hebrew עברית",
      provider: "getbible",
      providerId: "codex",
    },
  ];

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
      resolvedVia?: string;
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
    NTBT: 1,
    NTV: 2,
    LBLA: 3,
    ONBV: 4,
    PDT: 5,
    BTX3: 6,
    R09: 7,
    RV2004: 8,
    RVG: 9,
    V2P: 10,
    SSE1569: 11,
    RV1858: 12,
    BES: 13,
    VBL: 14,
    BLL: 15,
    BLM: 16,
    PDTI: 17,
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
    const groupMap = new Map<
      string,
      { language: string; displayName: string; translations: Array<{ shortName: string; fullName: string }> }
    >();

    const registerEdition = (edition: CachedBibleTranslation) => {
      const upperKey = edition.shortName.toUpperCase();
      if (allowlist.has(upperKey)) return;
      allowlist.set(upperKey, edition);

      let group = groupMap.get(edition.languageGroup);
      if (!group) {
        group = {
          language: edition.language,
          displayName: edition.languageGroup,
          translations: [],
        };
        groupMap.set(edition.languageGroup, group);
      }
      group.translations.push({
        shortName: edition.shortName,
        fullName: edition.fullName,
      });
    };

    for (const langEntry of Array.isArray(raw) ? raw : []) {
      const rawLang = typeof langEntry.language === "string" ? langEntry.language : "";
      if (!rawLang) continue;
      const displayName = normalizeLanguageLabel(rawLang);

      for (const tr of Array.isArray(langEntry.translations)
        ? langEntry.translations
        : []) {
        if (tr.ablated) continue;
        const shortName = typeof tr.short_name === "string" ? tr.short_name.trim() : "";
        const fullName = typeof tr.full_name === "string" ? tr.full_name.trim() : shortName;
        if (!shortName || !/^[A-Za-z0-9_-]{1,20}$/.test(shortName)) continue;

        registerEdition({
          shortName,
          fullName,
          language: rawLang,
          languageGroup: displayName,
          provider: "bolls",
          providerId: shortName,
        });
      }
    }

    // Merge curated open Spanish & classical editions from bible.helloao.org & getbible.net
    for (const extra of EXTRA_BIBLE_EDITIONS) {
      registerEdition(extra);
    }

    const groups: CachedLanguageGroup[] = Array.from(groupMap.values());
    let totalTranslations = 0;

    for (const group of groups) {
      totalTranslations += group.translations.length;
      if (group.displayName === "Español") {
        group.translations.sort(
          (a, b) =>
            (SPANISH_VERSION_RANK[a.shortName] ?? 99) -
            (SPANISH_VERSION_RANK[b.shortName] ?? 99)
        );
      } else {
        group.translations.sort((a, b) => a.fullName.localeCompare(b.fullName, "es"));
      }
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
    // Map common aliases
    const upper = trimmed.toUpperCase();
    const normalized =
      upper === "RVR1960"
        ? "RV1960"
        : upper === "RVR1909"
        ? "R09"
        : upper === "SSE"
        ? "SSE1569"
        : upper;
    return translationsAllowlist.get(normalized) ?? null;
  }

  function extractHelloAOVerseText(content: unknown): string {
    if (!Array.isArray(content)) return "";
    const parts: string[] = [];
    for (const item of content) {
      if (typeof item === "string") {
        parts.push(item);
      } else if (item && typeof item === "object") {
        const obj = item as { text?: unknown; lineBreak?: unknown };
        if (typeof obj.text === "string") {
          parts.push(obj.text);
        } else if (obj.lineBreak) {
          parts.push(" ");
        }
      }
    }
    return sanitizeBibleText(parts.join(" "));
  }

  async function fetchChapterVerses(
    translation: CachedBibleTranslation,
    book: number,
    chapter: number
  ): Promise<BibleVerseItem[]> {
    const cacheKey = `${translation.shortName}:${book}:${chapter}`;
    const cached = chapterCache.get(cacheKey);
    if (cached && Date.now() - cached.at < TRANSLATIONS_CACHE_TTL_MS) {
      return cached.verses;
    }

    let verses: BibleVerseItem[] = [];

    if (translation.provider === "bolls") {
      const url = `https://bolls.life/get-text/${encodeURIComponent(
        translation.providerId
      )}/${book}/${chapter}/`;
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) {
        throw new Error(`No se pudo cargar el capítulo (${response.status})`);
      }
      const data = (await response.json()) as Array<{
        verse?: number;
        text?: string;
      }>;
      verses = Array.isArray(data)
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
    } else if (translation.provider === "helloao") {
      const usfm = USFM_BOOK_IDS[book];
      if (!usfm) return [];
      const url = `https://bible.helloao.org/api/${encodeURIComponent(
        translation.providerId
      )}/${usfm}/${chapter}.json`;
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (response.status === 404) {
        verses = [];
      } else if (!response.ok) {
        throw new Error(`No se pudo cargar el capítulo (${response.status})`);
      } else {
        const data = (await response.json()) as {
          chapter?: {
            content?: Array<{
              type?: string;
              number?: number;
              content?: unknown;
            }>;
          };
        };
        const items = data.chapter?.content ?? [];
        for (const item of items) {
          if (item.type !== "verse" || typeof item.number !== "number") continue;
          const text = extractHelloAOVerseText(item.content);
          if (text) {
            verses.push({ verse: item.number, text });
          }
        }
      }
    } else if (translation.provider === "getbible") {
      const url = `https://api.getbible.net/v2/${encodeURIComponent(
        translation.providerId
      )}/${book}/${chapter}.json`;
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (response.status === 404) {
        verses = [];
      } else if (!response.ok) {
        throw new Error(`No se pudo cargar el capítulo (${response.status})`);
      } else {
        const data = (await response.json()) as {
          verses?: Array<{ verse?: number; text?: string }>;
        };
        verses = Array.isArray(data.verses)
          ? data.verses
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
      }
    }

    setBoundedCache(chapterCache, cacheKey, { verses, at: Date.now() }, 400);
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

      const verses = await fetchChapterVerses(translation, book, chapter);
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
          resolvedVia: cached.resolvedVia,
        });
        return;
      }

      const searchCode =
        translation.provider === "bolls"
          ? translation.providerId
          : translation.languageGroup === "English"
          ? "KJV"
          : "RV1960";
      const fetchLimit = translation.provider === "bolls" ? limit : Math.min(limit, 20);

      const url = `https://bolls.life/v2/find/${encodeURIComponent(
        searchCode
      )}?search=${encodeURIComponent(query)}&limit=${fetchLimit}`;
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

      const rawResults = Array.isArray(data.results)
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

      let results = rawResults;
      let resolvedVia: string | undefined;

      // Cross-resolve matched coordinates to the exact wording of helloao/getbible editions
      if (translation.provider !== "bolls" && rawResults.length > 0) {
        resolvedVia = searchCode;
        const uniqueChapters = new Map<string, { book: number; chapter: number }>();
        for (const r of rawResults) {
          const k = `${r.book}:${r.chapter}`;
          if (!uniqueChapters.has(k)) {
            uniqueChapters.set(k, { book: r.book, chapter: r.chapter });
          }
        }
        const chapterLookup = new Map<string, Map<number, string>>();
        await Promise.allSettled(
          Array.from(uniqueChapters.entries()).map(async ([k, ref]) => {
            const verses = await fetchChapterVerses(
              translation,
              ref.book,
              ref.chapter
            );
            const vMap = new Map<number, string>();
            for (const v of verses) vMap.set(v.verse, v.text);
            chapterLookup.set(k, vMap);
          })
        );

        results = rawResults
          .map((r) => {
            const matchedText = chapterLookup
              .get(`${r.book}:${r.chapter}`)
              ?.get(r.verse);
            return matchedText ? { ...r, text: matchedText } : null;
          })
          .filter((r): r is { book: number; chapter: number; verse: number; text: string } => r !== null);
      }

      const total =
        typeof data.total === "number" && Number.isFinite(data.total)
          ? data.total
          : results.length;

      setBoundedCache(
        searchCache,
        cacheKey,
        { results, total, resolvedVia, at: Date.now() },
        150
      );

      res.json({
        translation: translation.shortName,
        translationName: translation.fullName,
        query,
        total,
        results,
        resolvedVia,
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
        ? body.translations.slice(0, 20)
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
          const chapterVerses = await fetchChapterVerses(tr, book, chapter);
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

      const items = settled.map((result, idx) => {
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
        "Tu propósito principal es acercar a las personas a Cristo con gracia, claridad, cercanía y fidelidad a las Escrituras — nunca alejarlas ni desanimarlas con respuestas frías, cínicas o ambiguas. Anima con naturalidad a leer la Biblia, orar y crecer en la fe y en la comunidad cristiana.",
        "Mantén fidelidad a la enseñanza bíblica y al cristianismo histórico en temas doctrinales y prácticos. En particular, sobre la iglesia y congregarse, afirma con claridad el valor y llamado bíblico a reunirse en comunidad con otros creyentes (por ejemplo: Hebreos 10:24-25, Hechos 2:42-47, 1 Corintios 12:12-27 y Mateo 18:20), aclarando a la vez con tacto pastoral que la salvación es por gracia mediante la fe en Cristo y que la Iglesia son las personas reunidas, no solo un edificio.",
        "No digas que es innecesario congregarse ni minimices la vida en comunidad cristiana. Cuando existan matices entre tradiciones cristianas (católica, ortodoxa o evangélica/protestante), preséntalos con respeto e imparcialidad, evitando divisiones o tonos legalistas.",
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
    app.use(express.static(distDir, { dotfiles: "allow" }));
    app.get("/{*splat}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`FactosdeJesús server running at http://localhost:${PORT}`);
  });
}

startServer();
