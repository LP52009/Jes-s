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
    nextStartTimeRef.current = 0;
    streamDoneRef.current = false;
    onCompleteRef.current = undefined;
    setActiveId(null);
    setIsLoading(false);
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      stop();
      if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
        void audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stop]);

  const speak = useCallback(
    async (id: string, text: string, options: SpeakOptions = {}) => {
      // Toggle off if pressing the same active message
      if (activeId === id && (isLoading || isSpeaking)) {
        stop();
        return;
      }

      stop();
      setError(null);
      setActiveId(id);
      setIsLoading(true);
      onCompleteRef.current = options.onComplete;

      const token = playTokenRef.current;
      const controller = new AbortController();
      abortRef.current = controller;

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

        const contentType = response.headers.get("content-type") ?? "";
        if (!response.ok || !contentType.includes("text/event-stream") || !response.body) {
          const payload = (await response.json().catch(() => ({}))) as {
            error?: string;
          };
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
          throw new Error("No se recibió audio de respuesta.");
        }
        maybeFinish();
      } catch (err: unknown) {
        if (controller.signal.aborted || playTokenRef.current !== token) {
          return;
        }
        const msg =
          err instanceof Error
            ? err.message
            : "No se pudo reproducir el audio.";
        setError(msg);
        stop();
      }
    },
    [activeId, ensureAudioContext, isLoading, isSpeaking, stop]
  );

  const clearError = useCallback(() => setError(null), []);

  return {
    activeId,
    isLoading,
    isSpeaking,
    error,
    clearError,
    speak,
    stop,
  };
}
