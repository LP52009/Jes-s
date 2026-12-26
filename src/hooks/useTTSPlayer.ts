import { useCallback, useEffect, useRef, useState } from "react";
import type { VoiceName } from "../types";

const SAMPLE_RATE = 24000;

function base64ToFloat32PCM(base64: string): Float32Array {
  const binary = atob(base64);
  const byteLen = binary.length;
  const bytes = new Uint8Array(byteLen);
  for (let i = 0; i < byteLen; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const usableBytes = byteLen - (byteLen % 2);
  const view = new DataView(bytes.buffer, 0, usableBytes);
  const sampleCount = usableBytes / 2;
  const float32 = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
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

function splitIntoSpeechChunks(text: string): string[] {
  const sentences = text.match(/[^.!?\n]+[.!?\n]*/g) ?? [text];
  const chunks: string[] = [];
  let current = "";
  for (const raw of sentences) {
    const piece = raw.trim();
    if (!piece) continue;
    if ((current + " " + piece).trim().length <= 180) {
      current = (current + " " + piece).trim();
    } else {
      if (current) chunks.push(current);
      current = piece;
    }
  }
  if (current) chunks.push(current);
  return chunks.length > 0 ? chunks : [text];
}

function pickBestSpanishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return null;
  }
  const voices = window.speechSynthesis.getVoices();
  const spanish = voices.filter((v) => v.lang.toLowerCase().startsWith("es"));
  if (spanish.length === 0) return null;

  const score = (v: SpeechSynthesisVoice) => {
    const n = v.name.toLowerCase();
    const l = v.lang.toLowerCase();
    let s = 0;
    if (n.includes("natural") || n.includes("neural") || n.includes("online")) s += 50;
    if (n.includes("google")) s += 40;
    if (n.includes("microsoft") || n.includes("sabina") || n.includes("helena") || n.includes("pablo") || n.includes("dalia")) s += 30;
    if (n.includes("monica") || n.includes("paulina") || n.includes("jorge") || n.includes("sofia")) s += 25;
    if (l.startsWith("es-cl") || l.startsWith("es-mx") || l.startsWith("es-us") || l.startsWith("es-es")) s += 10;
    if (!v.localService) s += 5;
    return s;
  };

  return [...spanish].sort((a, b) => score(b) - score(a))[0] ?? null;
}

export interface SpeakOptions {
  voice?: VoiceName;
  onStart?: () => void;
  onComplete?: () => void;
}

export function useTTSPlayer() {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const nextStartTimeRef = useRef(0);
  const playTokenRef = useRef(0);
  const streamDoneRef = useRef(false);
  const onCompleteRef = useRef<(() => void) | undefined>(undefined);

  const ensureAudioContext = useCallback(() => {
    if (!audioCtxRef.current || audioCtxRef.current.state === "closed") {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      audioCtxRef.current = new AudioCtx({ sampleRate: SAMPLE_RATE });
    }
    if (audioCtxRef.current.state === "suspended") {
      void audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  }, []);

  const stop = useCallback(() => {
    playTokenRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    for (const src of sourcesRef.current) {
      try {
        src.onended = null;
        src.stop();
        src.disconnect();
      } catch {
        // Already stopped
      }
    }
    sourcesRef.current.clear();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore synthesis cancel errors
      }
    }
    nextStartTimeRef.current = 0;
    streamDoneRef.current = false;
    onCompleteRef.current = undefined;
    setActiveId(null);
    setIsLoading(false);
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      // Trigger initial voice loading in Chromium browsers
      window.speechSynthesis.getVoices();
      const handleVoicesChanged = () => {
        window.speechSynthesis.getVoices();
      };
      window.speechSynthesis.addEventListener?.("voiceschanged", handleVoicesChanged);
      return () => {
        window.speechSynthesis.removeEventListener?.("voiceschanged", handleVoicesChanged);
        stop();
        if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
          void audioCtxRef.current.close().catch(() => {});
        }
      };
    }
    return () => {
      stop();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stop]);

  const speakWithDeviceVoice = useCallback(
    (
      token: number,
      rawText: string,
      options: SpeakOptions,
      reasonNotice?: string
    ): boolean => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        return false;
      }

      const cleaned = cleanTextForSpeech(rawText);
      if (!cleaned) return false;

      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }

      const chunks = splitIntoSpeechChunks(cleaned);
      const selectedVoice = pickBestSpanishVoice();

      setNotice(reasonNotice ?? null);
      setIsLoading(false);
      setIsSpeaking(true);
      options.onStart?.();

      let index = 0;

      const speakNext = () => {
        if (playTokenRef.current !== token) return;
        if (index >= chunks.length) {
          const cb = onCompleteRef.current;
          onCompleteRef.current = undefined;
          setActiveId(null);
          setIsLoading(false);
          setIsSpeaking(false);
          cb?.();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(chunks[index]);
        utterance.lang = selectedVoice?.lang || "es-ES";
        if (selectedVoice) utterance.voice = selectedVoice;
        utterance.rate = 1.02;
        utterance.pitch = 1;

        utterance.onend = () => {
          if (playTokenRef.current !== token) return;
          index += 1;
          speakNext();
        };

        utterance.onerror = (event) => {
          if (playTokenRef.current !== token) return;
          // Ignore intentional cancellations
          if (event.error === "canceled" || event.error === "interrupted") return;
          setError("No se pudo reproducir la voz del dispositivo.");
          stop();
        };

        window.speechSynthesis.speak(utterance);
      };

      speakNext();
      return true;
    },
    [stop]
  );

  const speak = useCallback(
    async (id: string, text: string, options: SpeakOptions = {}) => {
      if (activeId === id && (isLoading || isSpeaking)) {
        stop();
        return;
      }

      stop();
      setError(null);
      setNotice(null);
      setActiveId(id);
      setIsLoading(true);
      onCompleteRef.current = options.onComplete;

      const token = playTokenRef.current;

      // Immediate unlimited device voice (default) — no quota or API limit
      if (!options.voice || options.voice === "device") {
        const started = speakWithDeviceVoice(token, text, options);
        if (!started) {
          setError("Tu navegador no tiene soporte de voz integrado.");
          stop();
        }
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      const timeoutId = window.setTimeout(() => {
        if (!controller.signal.aborted) {
          controller.abort("timeout");
        }
      }, 6000);

      const ctx = ensureAudioContext();
      nextStartTimeRef.current = ctx.currentTime + 0.05;
      streamDoneRef.current = false;

      const maybeFinish = () => {
        if (playTokenRef.current !== token) return;
        if (streamDoneRef.current && sourcesRef.current.size === 0) {
          const cb = onCompleteRef.current;
          onCompleteRef.current = undefined;
          setActiveId(null);
          setIsLoading(false);
          setIsSpeaking(false);
          cb?.();
        }
      };

      const scheduleChunk = (pcmBase64: string) => {
        if (playTokenRef.current !== token) return;
        const float32 = base64ToFloat32PCM(pcmBase64);
        if (float32.length === 0) return;

        const buffer = ctx.createBuffer(1, float32.length, SAMPLE_RATE);
        buffer.getChannelData(0).set(float32);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);

        const startAt = Math.max(ctx.currentTime + 0.02, nextStartTimeRef.current);
        source.start(startAt);
        nextStartTimeRef.current = startAt + buffer.duration;

        sourcesRef.current.add(source);
        source.onended = () => {
          sourcesRef.current.delete(source);
          maybeFinish();
        };
      };

      try {
        const response = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            voice: options.voice || "Kore",
            stream: true,
          }),
          signal: controller.signal,
        });

        window.clearTimeout(timeoutId);

        const contentType = response.headers.get("content-type") ?? "";
        if (!response.ok || !contentType.includes("text/event-stream") || !response.body) {
          const payload = (await response.json().catch(() => ({}))) as {
            error?: string;
            code?: string;
          };

          const isRateLimit =
            response.status === 429 || payload.code === "RATE_LIMIT";
          const fallbackNote = isRateLimit
            ? "Usando voz del dispositivo (se alcanzó el límite gratuito de voz Gemini)."
            : "Usando voz del dispositivo en este momento.";

          const fellBack = speakWithDeviceVoice(
            token,
            text,
            options,
            fallbackNote
          );
          if (fellBack) return;

          throw new Error(
            payload.error || "No se pudo reproducir la voz del asistente."
          );
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let started = false;

        while (true) {
          const { value, done } = await reader.read();
          if (done || playTokenRef.current !== token) break;

          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split("\n\n");
          buffer = events.pop() ?? "";

          for (const rawEvent of events) {
            const dataLine = rawEvent
              .split("\n")
              .find((line) => line.startsWith("data: "));
            if (!dataLine) continue;

            const parsed = JSON.parse(dataLine.slice(6)) as {
              audio?: string;
              done?: boolean;
              error?: string;
            };

            if (parsed.error) {
              throw new Error(parsed.error);
            }

            if (parsed.audio) {
              if (!started) {
                started = true;
                setIsLoading(false);
                setIsSpeaking(true);
                options.onStart?.();
              }
              scheduleChunk(parsed.audio);
            }
          }
        }

        if (playTokenRef.current !== token) return;
        streamDoneRef.current = true;
        if (!started) {
          const fellBack = speakWithDeviceVoice(
            token,
            text,
            options,
            "Usando voz del dispositivo en este momento."
          );
          if (fellBack) return;
          throw new Error("No se recibió audio de respuesta.");
        }
        maybeFinish();
      } catch (err: unknown) {
        window.clearTimeout(timeoutId);
        if (playTokenRef.current !== token) return;

        // Abort triggered by our 6s timeout -> fall back to device voice immediately
        const isTimeoutAbort =
          controller.signal.aborted && controller.signal.reason === "timeout";
        if (controller.signal.aborted && !isTimeoutAbort) {
          return;
        }

        const fellBack = speakWithDeviceVoice(
          token,
          text,
          options,
          "Usando voz del dispositivo (la voz de Gemini tardó en responder)."
        );
        if (fellBack) return;

        const msg =
          err instanceof Error
            ? err.message
            : "No se pudo reproducir el audio.";
        setError(msg);
        stop();
      }
    },
    [activeId, ensureAudioContext, isLoading, isSpeaking, speakWithDeviceVoice, stop]
  );

  const clearError = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);

  return {
    activeId,
    isLoading,
    isSpeaking,
    error,
    notice,
    clearError,
    speak,
    stop,
  };
}
