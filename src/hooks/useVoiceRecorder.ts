import { useCallback, useEffect, useRef, useState } from "react";

export interface RecorderOptions {
  /** Automatically stop recording after detecting speech followed by silence */
  autoStopOnSilence?: boolean;
  /** Milliseconds of silence after speech before auto-stopping */
  silenceMs?: number;
  /** Reuse an already-open microphone stream for instant barge-in transition */
  existingStream?: MediaStream;
  /** Prefer unlimited browser SpeechRecognition when available (default: true) */
  preferDevice?: boolean;
  /** Called with transcribed text when recording finishes successfully */
  onTranscript?: (text: string) => void;
  /** Called when recording finishes with no detected speech */
  onEmpty?: () => void;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string };
  }>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function pickSupportedMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];
  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return "";
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = result.indexOf(",");
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error("No se pudo leer el audio grabado."));
    reader.readAsDataURL(blob);
  });
}

export function useVoiceRecorder() {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelledRef = useRef(false);
  const mimeTypeRef = useRef("audio/webm");
  const speechDetectedRef = useRef(false);
  const silenceStartRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const pulseTimerRef = useRef<number | null>(null);

  const cleanupMedia = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (pulseTimerRef.current !== null) {
      window.clearInterval(pulseTimerRef.current);
      pulseTimerRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== "closed") {
      void audioCtxRef.current.close().catch(() => {});
    }
    audioCtxRef.current = null;
    analyserRef.current = null;
    setAudioLevel(0);
  }, []);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      cleanupMedia();
    };
  }, [cleanupMedia]);

  const stopRecording = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore
      }
      return;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch {
        // Ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
    cleanupMedia();
    setIsRecording(false);
    setDurationSec(0);
    setError(null);
  }, [cleanupMedia]);

  const startMediaRecorder = useCallback(
    async (options: RecorderOptions = {}) => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setError("Tu navegador no permite usar el micrófono en esta página.");
        return false;
      }

      try {
        const stream =
          options.existingStream && options.existingStream.active
            ? options.existingStream
            : await navigator.mediaDevices.getUserMedia({
                audio: {
                  echoCancellation: true,
                  noiseSuppression: true,
                  autoGainControl: true,
                },
              });
        streamRef.current = stream;

        const mimeType = pickSupportedMimeType();
        mimeTypeRef.current = mimeType || "audio/webm";
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        chunksRef.current = [];
        cancelledRef.current = false;
        speechDetectedRef.current = false;
        silenceStartRef.current = null;
        startedAtRef.current = Date.now();
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (event) => {
          if (event.data && event.data.size > 0) {
            chunksRef.current.push(event.data);
          }
        };

        recorder.onstop = async () => {
          const wasCancelled = cancelledRef.current;
          const recordedMime =
            recorder.mimeType || mimeTypeRef.current || "audio/webm";
          const recordedChunks = chunksRef.current;
          chunksRef.current = [];
          cleanupMedia();
          setIsRecording(false);
          setDurationSec(0);

          if (wasCancelled || recordedChunks.length === 0) {
            return;
          }

          const blob = new Blob(recordedChunks, { type: recordedMime });
          if (blob.size < 250) {
            options.onEmpty?.();
            return;
          }

          setIsTranscribing(true);
          try {
            const base64 = await blobToBase64(blob);
            const response = await fetch("/api/transcribe", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                audio: base64,
                mimeType: recordedMime,
              }),
            });

            const payload = (await response.json()) as {
              text?: string;
              error?: string;
            };

            if (!response.ok) {
              throw new Error(
                payload.error || "No se pudo transcribir tu voz."
              );
            }

            const transcript = (payload.text ?? "").trim();
            if (!transcript) {
              options.onEmpty?.();
            } else {
              options.onTranscript?.(transcript);
            }
          } catch (err: unknown) {
            const msg =
              err instanceof Error
                ? err.message
                : "No se pudo transcribir tu voz. Inténtalo de nuevo.";
            setError(msg);
            options.onEmpty?.();
          } finally {
            setIsTranscribing(false);
          }
        };

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 512;
          source.connect(analyser);
          audioCtxRef.current = audioCtx;
          analyserRef.current = analyser;

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const silenceLimit = options.silenceMs ?? 1600;

          const tick = () => {
            if (!analyserRef.current) return;
            analyserRef.current.getByteTimeDomainData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              const v = (dataArray[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / dataArray.length);
            const normalized = Math.min(1, rms * 4.5);
            setAudioLevel(normalized);

            if (options.autoStopOnSilence) {
              const elapsed = Date.now() - startedAtRef.current;
              if (rms > 0.045) {
                speechDetectedRef.current = true;
                silenceStartRef.current = null;
              } else if (speechDetectedRef.current && elapsed > 900) {
                if (silenceStartRef.current === null) {
                  silenceStartRef.current = Date.now();
                } else if (Date.now() - silenceStartRef.current > silenceLimit) {
                  if (
                    mediaRecorderRef.current &&
                    mediaRecorderRef.current.state === "recording"
                  ) {
                    mediaRecorderRef.current.stop();
                    return;
                  }
                }
              }
            }

            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        }

        recorder.start(150);
        setIsRecording(true);
        setDurationSec(0);

        timerRef.current = window.setInterval(() => {
          setDurationSec((prev) => {
            if (prev >= 89) {
              stopRecording();
              return prev;
            }
            return prev + 1;
          });
        }, 1000);

        return true;
      } catch (err: unknown) {
        cleanupMedia();
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setError(
            "Permiso de micrófono denegado. Actívalo en el candado del navegador para hablar."
          );
        } else if (name === "NotFoundError") {
          setError("No se encontró un micrófono conectado en este dispositivo.");
        } else {
          setError("No se pudo iniciar el micrófono. Inténtalo nuevamente.");
        }
        return false;
      }
    },
    [cleanupMedia, stopRecording]
  );

  const startRecording = useCallback(
    async (options: RecorderOptions = {}) => {
      setError(null);
      const preferDevice = options.preferDevice !== false;
      const RecognitionCtor = preferDevice ? getSpeechRecognitionCtor() : null;

      // Unlimited zero-quota browser speech recognition (with seamless fallback)
      if (RecognitionCtor) {
        // Release any handed-off barge-in stream so SpeechRecognition can own the mic cleanly
        if (options.existingStream) {
          options.existingStream.getTracks().forEach((track) => track.stop());
        }

        try {
          const recognition = new RecognitionCtor();
          recognition.lang = "es-ES";
          recognition.continuous = !options.autoStopOnSilence;
          recognition.interimResults = true;
          recognition.maxAlternatives = 1;

          cancelledRef.current = false;
          let finalTranscript = "";
          let latestInterim = "";
          let fellBack = false;
          let lastError: string | null = null;
          let phaseStep = 0;

          recognitionRef.current = recognition;
          setIsRecording(true);
          setDurationSec(0);

          pulseTimerRef.current = window.setInterval(() => {
            phaseStep += 0.45;
            const level = 0.25 + Math.abs(Math.sin(phaseStep)) * 0.45;
            setAudioLevel(level);
          }, 120);

          timerRef.current = window.setInterval(() => {
            setDurationSec((prev) => {
              if (prev >= 89) {
                stopRecording();
                return prev;
              }
              return prev + 1;
            });
          }, 1000);

          recognition.onresult = (event) => {
            let builtFinal = "";
            let builtInterim = "";
            for (let i = 0; i < event.results.length; i++) {
              const result = event.results[i];
              const chunk = result[0]?.transcript ?? "";
              if (result.isFinal) {
                builtFinal += chunk + " ";
              } else {
                builtInterim += chunk;
              }
            }
            if (builtFinal.trim()) {
              finalTranscript = builtFinal.trim();
            }
            latestInterim = builtInterim.trim();
            // Boost visual waveform activity when speech is actively arriving
            setAudioLevel(latestInterim || builtFinal ? 0.85 : 0.35);
          };

          recognition.onerror = (event) => {
            lastError = event.error;
            if (event.error === "not-allowed" || event.error === "service-not-allowed") {
              if (event.error === "service-not-allowed") {
                fellBack = true;
              } else {
                setError(
                  "Permiso de micrófono denegado. Actívalo en el candado del navegador para hablar."
                );
              }
            } else if (event.error === "audio-capture") {
              setError("No se encontró un micrófono conectado en este dispositivo.");
            } else if (event.error === "network") {
              fellBack = true;
            }
          };

          recognition.onend = () => {
            recognitionRef.current = null;
            cleanupMedia();
            setIsRecording(false);
            setDurationSec(0);

            if (cancelledRef.current) return;

            if (fellBack) {
              void startMediaRecorder({ ...options, existingStream: undefined });
              return;
            }

            const combined = (finalTranscript || latestInterim).trim();
            if (combined) {
              options.onTranscript?.(combined);
            } else if (lastError === "no-speech" || !lastError) {
              options.onEmpty?.();
            } else if (lastError !== "aborted") {
              options.onEmpty?.();
            }
          };

          recognition.start();
          return true;
        } catch {
          recognitionRef.current = null;
          cleanupMedia();
          setIsRecording(false);
          // Fall back to MediaRecorder + /api/transcribe
          return startMediaRecorder({ ...options, existingStream: undefined });
        }
      }

      return startMediaRecorder(options);
    },
    [cleanupMedia, startMediaRecorder, stopRecording]
  );

  const clearError = useCallback(() => setError(null), []);

  return {
    isRecording,
    isTranscribing,
    durationSec,
    audioLevel,
    error,
    clearError,
    startRecording,
    stopRecording,
    cancelRecording,
  };
}
