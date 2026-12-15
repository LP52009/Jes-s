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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "1mb" }));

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
        "Responde siempre en español claro, cálido, respetuoso y editorial, combinando rigor histórico del siglo I (Judea y Galilea, idioma arameo, fuentes bíblicas y hallazgos arqueológicos verificados) con claridad espiritual.",
        `Cuando cites pasajes bíblicos, utiliza preferentemente el estilo y texto de la traducción ${TRANSLATION_NAMES[translation]}.`,
        includeHistorical
          ? "Incluye cuando sea pertinente un apartado breve titulado 'Contexto histórico' con detalles culturales, geográficos o arqueológicos del siglo I."
          : "Mantén la respuesta centrada directamente en la pregunta sin extenderte en notas arqueológicas adicionales.",
        includeRefs
          ? "Incluye referencias bíblicas exactas (libro, capítulo y versículo, por ejemplo: Mateo 5:3-10) al final o integradas con naturalidad."
          : "Menciona los pasajes de forma narrativa sin recargar con múltiples citas numeradas.",
        "No inventes datos arqueológicos ni atribuyas versículos inexistentes. Estructura tus respuestas en párrafos breves y legibles, sin formato excesivo ni jerga técnica artificial.",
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

      const interaction = await ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: promptInput,
        system_instruction: systemInstruction,
        generation_config: {
          thinking_level: "low",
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
      console.error("Error en /api/chat:", message);

      if (message.includes("429") || message.includes("RESOURCE_EXHAUSTED")) {
        res.status(429).json({
          error:
            "Se alcanzó temporalmente el límite de consultas. Espera unos segundos e inténtalo de nuevo.",
        });
        return;
      }

      if (
        message.includes("403") ||
        message.includes("PERMISSION_DENIED") ||
        message.includes("API_KEY_INVALID")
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
