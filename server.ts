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
