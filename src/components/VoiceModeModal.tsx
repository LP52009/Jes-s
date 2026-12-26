import { useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, Mic, MicOff, Square, Volume2, X } from "lucide-react";
import { useTTSPlayer } from "../hooks/useTTSPlayer";
import { useVoiceRecorder } from "../hooks/useVoiceRecorder";
import type { BibleTranslation, VoiceName } from "../types";

export const VOICE_OPTIONS: Array<{
  id: VoiceName;
  label: string;
  tone: string;
}> = [
  { id: "device", label: "Dispositivo", tone: "Gratuita e ilimitada" },
  { id: "Kore", label: "Kore", tone: "Cálida y clara (Gemini)" },
  { id: "Zephyr", label: "Zephyr", tone: "Serena y amable (Gemini)" },
  { id: "Puck", label: "Puck", tone: "Ágil y natural (Gemini)" },
  { id: "Charon", label: "Charon", tone: "Profunda y pausada (Gemini)" },
  { id: "Fenrir", label: "Fenrir", tone: "Firme y cercana (Gemini)" },
];

type VoicePhase =
  | "idle"
  | "listening"
  | "transcribing"
  | "thinking"
  | "speaking";

interface VoiceModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  voice: VoiceName;
  onChangeVoice: (voice: VoiceName) => void;
  translation: BibleTranslation;
  onSendVoiceMessage: (transcript: string) => Promise<string | null>;
}

export function VoiceModeModal({
  isOpen,
  onClose,
  voice,
  onChangeVoice,
  translation,
  onSendVoiceMessage,
}: VoiceModeModalProps) {
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [userCaption, setUserCaption] = useState("");
  const [assistantCaption, setAssistantCaption] = useState("");
  const [statusError, setStatusError] = useState<string | null>(null);
  const [autoListen, setAutoListen] = useState(true);
  const [bargeInEnabled, setBargeInEnabled] = useState(true);
  const [wasInterrupted, setWasInterrupted] = useState(false);

  const recorder = useVoiceRecorder();
  const tts = useTTSPlayer();

  const isOpenRef = useRef(isOpen);
  const voiceRef = useRef(voice);
  const autoListenRef = useRef(autoListen);
  const sendTurnRef = useRef(onSendVoiceMessage);
  const mountedRef = useRef(true);
  const turnTokenRef = useRef(0);
  const monitorStreamRef = useRef<MediaStream | null>(null);
  const monitorCtxRef = useRef<AudioContext | null>(null);
  const monitorRafRef = useRef<number | null>(null);
  const monitorTimerRef = useRef<number | null>(null);

  const stopBargeInMonitor = useCallback((releaseTracks = true) => {
    if (monitorTimerRef.current !== null) {
      window.clearTimeout(monitorTimerRef.current);
      monitorTimerRef.current = null;
    }
    if (monitorRafRef.current !== null) {
      cancelAnimationFrame(monitorRafRef.current);
      monitorRafRef.current = null;
    }
    if (monitorCtxRef.current && monitorCtxRef.current.state !== "closed") {
      void monitorCtxRef.current.close().catch(() => {});
    }
    monitorCtxRef.current = null;
    if (releaseTracks && monitorStreamRef.current) {
      monitorStreamRef.current.getTracks().forEach((track) => track.stop());
    }
    monitorStreamRef.current = null;
  }, []);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    voiceRef.current = voice;
  }, [voice]);

  useEffect(() => {
    autoListenRef.current = autoListen;
  }, [autoListen]);

  useEffect(() => {
    sendTurnRef.current = onSendVoiceMessage;
  }, [onSendVoiceMessage]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const beginListeningRef = useRef<
    (existingStream?: MediaStream, interrupted?: boolean) => Promise<void>
  >(async () => {});

  const handleTranscriptReady = useCallback(
    async (transcript: string) => {
      if (!isOpenRef.current || !mountedRef.current) return;
      const myToken = ++turnTokenRef.current;
      stopBargeInMonitor(true);
      setWasInterrupted(false);
      setUserCaption(transcript);
      setAssistantCaption("");
      setStatusError(null);
      setPhase("thinking");

      try {
        const reply = await sendTurnRef.current(transcript);
        if (
          !isOpenRef.current ||
          !mountedRef.current ||
          turnTokenRef.current !== myToken
        ) {
          return;
        }

        if (!reply) {
          setPhase("idle");
          setStatusError("No se pudo obtener respuesta en este momento.");
          return;
        }

        setAssistantCaption(reply);
        setPhase("speaking");

        await tts.speak(`voice-mode-${Date.now()}`, reply, {
          voice: voiceRef.current,
          onComplete: () => {
            if (
              !isOpenRef.current ||
              !mountedRef.current ||
              turnTokenRef.current !== myToken
            ) {
              return;
            }
            if (autoListenRef.current) {
              void beginListeningRef.current();
            } else {
              setPhase("idle");
            }
          },
        });
      } catch {
        if (
          !isOpenRef.current ||
          !mountedRef.current ||
          turnTokenRef.current !== myToken
        ) {
          return;
        }
        setPhase("idle");
        setStatusError("Ocurrió un error al procesar tu pregunta de voz.");
      }
    },
    [stopBargeInMonitor, tts]
  );

  const beginListening = useCallback(
    async (existingStream?: MediaStream, interrupted = false) => {
      if (!isOpenRef.current || !mountedRef.current) return;
      turnTokenRef.current += 1;
      stopBargeInMonitor(!existingStream);
      tts.stop();
      setStatusError(null);
      setWasInterrupted(interrupted);
      setPhase("listening");

      const started = await recorder.startRecording({
        autoStopOnSilence: true,
        silenceMs: 1500,
        existingStream,
        onTranscript: (text) => {
          void handleTranscriptReady(text);
        },
        onEmpty: () => {
          if (!isOpenRef.current || !mountedRef.current) return;
          setWasInterrupted(false);
          setPhase("idle");
        },
      });

      if (!started && isOpenRef.current && mountedRef.current) {
        setWasInterrupted(false);
        setPhase("idle");
      }
    },
    [handleTranscriptReady, recorder, stopBargeInMonitor, tts]
  );

  useEffect(() => {
    beginListeningRef.current = beginListening;
  }, [beginListening]);

  // Hands-free barge-in: listen for user speech while AI is speaking
  useEffect(() => {
    if (!isOpen || phase !== "speaking" || !bargeInEnabled) {
      stopBargeInMonitor(true);
      return;
    }

    let cancelled = false;
    monitorTimerRef.current = window.setTimeout(async () => {
      if (cancelled || !isOpenRef.current) return;
      if (!navigator.mediaDevices?.getUserMedia) return;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        if (cancelled || !isOpenRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        monitorStreamRef.current = stream;

        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;

        const ctx = new AudioCtx();
        monitorCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        let speechStart: number | null = null;

        const watch = () => {
          if (cancelled || !monitorCtxRef.current) return;
          analyser.getByteTimeDomainData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const v = (dataArray[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.sqrt(sum / dataArray.length);

          // Higher threshold + sustained duration prevents self-echo triggers
          if (rms > 0.085) {
            if (speechStart === null) {
              speechStart = Date.now();
            } else if (Date.now() - speechStart >= 220) {
              cancelled = true;
              const reusableStream = monitorStreamRef.current ?? undefined;
              // Hand off ownership of the open stream to recorder without stopping tracks
              stopBargeInMonitor(false);
              void beginListeningRef.current(reusableStream, true);
              return;
            }
          } else {
            speechStart = null;
          }

          monitorRafRef.current = requestAnimationFrame(watch);
        };

        monitorRafRef.current = requestAnimationFrame(watch);
      } catch {
        // Ignore silent barge-in setup failures (user can still tap to interrupt)
      }
    }, 450);

    return () => {
      cancelled = true;
      stopBargeInMonitor(true);
    };
  }, [bargeInEnabled, isOpen, phase, stopBargeInMonitor]);

  // Sync transcribing state from recorder hook
  useEffect(() => {
    if (!isOpen) return;
    if (recorder.isTranscribing) {
      setPhase("transcribing");
    }
  }, [isOpen, recorder.isTranscribing]);

  // Start listening automatically when modal opens; clean up on close
  useEffect(() => {
    if (isOpen) {
      setUserCaption("");
      setAssistantCaption("");
      setStatusError(null);
      setWasInterrupted(false);
      void beginListening();
    } else {
      turnTokenRef.current += 1;
      stopBargeInMonitor(true);
      recorder.cancelRecording();
      tts.stop();
      setPhase("idle");
      setWasInterrupted(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Escape key closes voice mode
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const displayedError = statusError || recorder.error || tts.error;

  const handleOrbClick = () => {
    if (phase === "listening") {
      recorder.stopRecording();
      return;
    }
    if (phase === "speaking" || phase === "thinking") {
      turnTokenRef.current += 1;
      stopBargeInMonitor(true);
      tts.stop();
      void beginListening(undefined, true);
      return;
    }
    if (phase === "idle") {
      void beginListening();
    }
  };

  const handleClose = () => {
    turnTokenRef.current += 1;
    stopBargeInMonitor(true);
    recorder.cancelRecording();
    tts.stop();
    onClose();
  };

  const phaseLabel =
    phase === "listening"
      ? wasInterrupted
        ? "Te escucho..."
        : "Escuchando..."
      : phase === "transcribing"
      ? "Transcribiendo tu voz..."
      : phase === "thinking"
      ? "Pensando respuesta..."
      : phase === "speaking"
      ? "FactosdeJesús está hablando..."
      : "Toca el círculo para hablar";

  const orbScale =
    phase === "listening"
      ? 1 + recorder.audioLevel * 0.22
      : phase === "speaking"
      ? 1.06
      : 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modo de voz con FactosdeJesús"
      className="fixed inset-0 z-50 bg-[#FAF7F2]/98 backdrop-blur-md flex flex-col justify-between p-5 sm:p-8"
    >
      {/* Top Bar */}
      <div className="max-w-3xl w-full mx-auto flex items-center justify-between gap-4">
        <div>
          <p className="font-serif text-2xl font-semibold text-[#1F1A14] leading-none">
            FactosdeJesús
          </p>
          <p className="text-xs text-[#847868] mt-1">
            Conversación por voz · {translation}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label htmlFor="voice-mode-select" className="sr-only">
            Seleccionar voz
          </label>
          <select
            id="voice-mode-select"
            value={voice}
            onChange={(e) => onChangeVoice(e.target.value as VoiceName)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FDFBF7] border border-[#E5DDD0] text-xs font-medium text-[#1F1A14] focus:border-[#A67C2E] focus:outline-none"
          >
            {VOICE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label} · {opt.tone}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleClose}
            aria-label="Salir del modo voz"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#F3EDE2] hover:bg-[#E5DDD0] text-[#1F1A14] flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Center Reactive Orb & Captions */}
      <div className="max-w-xl w-full mx-auto flex-1 flex flex-col items-center justify-center text-center py-6">
        <div className="relative flex items-center justify-center mb-8">
          {/* Outer halo rings */}
          <span
            aria-hidden="true"
            className={`absolute rounded-full transition-transform duration-150 ${
              phase === "listening" || phase === "speaking"
                ? "w-56 h-56 sm:w-64 sm:h-64 bg-[#F5ECD8]/80 animate-pulse"
                : "w-48 h-48 sm:w-52 sm:h-52 bg-[#F3EDE2]/60"
            }`}
          />
          <span
            aria-hidden="true"
            className={`absolute w-44 h-44 sm:w-48 sm:h-48 rounded-full border border-[#DFC99B]/80 transition-transform duration-100 ${
              phase === "thinking" || phase === "transcribing"
                ? "animate-ping opacity-30"
                : "opacity-80"
            }`}
            style={{
              transform: `scale(${orbScale})`,
            }}
          />

          <button
            type="button"
            onClick={handleOrbClick}
            aria-label={
              phase === "listening"
                ? "Terminar de hablar y enviar"
                : phase === "speaking"
                ? "Interrumpir y hablar"
                : "Iniciar conversación por voz"
            }
            style={{ transform: `scale(${orbScale})` }}
            className={`relative w-36 h-36 sm:w-40 sm:h-40 rounded-full shadow-lg flex flex-col items-center justify-center gap-2 transition-all duration-150 border-2 ${
              phase === "listening"
                ? "bg-[#1F1A14] border-[#A67C2E] text-[#FAF7F2]"
                : phase === "speaking"
                ? "bg-[#A67C2E] border-[#805C1B] text-white"
                : phase === "thinking" || phase === "transcribing"
                ? "bg-[#F5ECD8] border-[#A67C2E] text-[#805C1B]"
                : "bg-[#FDFBF7] border-[#DFC99B] text-[#1F1A14] hover:border-[#A67C2E]"
            }`}
          >
            {phase === "listening" ? (
              <div className="flex items-center gap-1.5 h-10" aria-hidden="true">
                {[0.45, 0.85, 1, 0.75, 0.5].map((mult, idx) => (
                  <span
                    key={idx}
                    className="w-1.5 rounded-full bg-[#DFC99B] transition-all duration-75"
                    style={{
                      height: `${Math.max(10, Math.round(12 + recorder.audioLevel * 30 * mult))}px`,
                    }}
                  />
                ))}
              </div>
            ) : phase === "speaking" ? (
              <div className="flex items-center gap-1.5 h-10" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((idx) => (
                  <span
                    key={idx}
                    className="w-1.5 rounded-full bg-white animate-pulse"
                    style={{
                      height: `${18 + ((idx * 9) % 22)}px`,
                      animationDelay: `${idx * 120}ms`,
                    }}
                  />
                ))}
              </div>
            ) : phase === "thinking" || phase === "transcribing" ? (
              <AudioLines className="w-10 h-10 animate-pulse" strokeWidth={1.75} />
            ) : (
              <Mic className="w-10 h-10 text-[#805C1B]" strokeWidth={1.75} />
            )}
          </button>
        </div>

        <p className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F1A14]">
          {phaseLabel}
        </p>

        {phase === "listening" && (
          <p className="text-xs text-[#847868] mt-1.5 tabular-nums">
            Habla con naturalidad · se envía automáticamente al terminar ({recorder.durationSec}s)
          </p>
        )}

        {phase === "speaking" && (
          <p className="text-xs text-[#847868] mt-1.5">
            {bargeInEnabled
              ? "Habla cuando quieras o toca el círculo para interrumpir"
              : "Toca el círculo si deseas interrumpir y hacer otra pregunta"}
          </p>
        )}

        {phase === "thinking" && (
          <p className="text-xs text-[#847868] mt-1.5">
            Toca el círculo si prefieres cancelar y preguntar otra cosa
          </p>
        )}

        {/* Live Transcript Preview */}
        <div className="mt-6 w-full space-y-3 min-h-[88px]">
          {userCaption && (
            <p className="text-sm text-[#5C5246] bg-[#F3EDE2]/75 border border-[#EAE2D6] rounded-xl px-4 py-2.5 inline-block max-w-full">
              “{userCaption}”
            </p>
          )}
          {assistantCaption && (
            <p className="text-sm sm:text-[15px] leading-relaxed text-[#1F1A14] line-clamp-4 max-w-lg mx-auto">
              {assistantCaption.replace(/\*\*/g, "")}
            </p>
          )}
          {tts.notice && !displayedError && (
            <p className="text-xs text-[#805C1B] bg-[#F5ECD8]/80 border border-[#DFC99B] rounded-xl px-4 py-2 max-w-md mx-auto">
              {tts.notice}
            </p>
          )}
          {displayedError && (
            <p
              role="alert"
              className="text-xs text-[#7A2E24] bg-[#FDF4F2] border border-[#E6C8C2] rounded-xl px-4 py-2.5 max-w-md mx-auto"
            >
              {displayedError}
            </p>
          )}
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="max-w-md w-full mx-auto flex flex-col items-center gap-4">
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => {
              if (phase === "listening") {
                recorder.cancelRecording();
                setPhase("idle");
              } else {
                void beginListening();
              }
            }}
            aria-label={
              phase === "listening" ? "Silenciar micrófono" : "Activar micrófono"
            }
            className={`w-14 h-14 rounded-full flex items-center justify-center border transition-colors ${
              phase === "listening"
                ? "bg-[#FDFBF7] border-[#E5DDD0] text-[#1F1A14] hover:bg-[#F3EDE2]"
                : "bg-[#1F1A14] border-[#1F1A14] text-[#FAF7F2] hover:bg-[#332B22]"
            }`}
          >
            {phase === "listening" ? (
              <MicOff className="w-5 h-5" />
            ) : (
              <Mic className="w-5 h-5" />
            )}
          </button>

          {phase === "speaking" ? (
            <button
              type="button"
              onClick={() => {
                tts.stop();
                setPhase("idle");
              }}
              aria-label="Detener voz del asistente"
              className="h-14 px-6 rounded-full bg-[#A67C2E] hover:bg-[#805C1B] text-white text-sm font-semibold flex items-center gap-2 transition-colors"
            >
              <Square className="w-4 h-4 fill-current" />
              <span>Detener</span>
            </button>
          ) : phase === "listening" ? (
            <button
              type="button"
              onClick={() => recorder.stopRecording()}
              className="h-14 px-6 rounded-full bg-[#A67C2E] hover:bg-[#805C1B] text-white text-sm font-semibold flex items-center gap-2 transition-colors"
            >
              <Volume2 className="w-4 h-4" />
              <span>Enviar ahora</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={handleClose}
            aria-label="Finalizar modo voz"
            className="w-14 h-14 rounded-full bg-[#8C3428] hover:bg-[#70281E] text-white flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#5C5246]">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={bargeInEnabled}
              onChange={(e) => setBargeInEnabled(e.target.checked)}
              className="accent-[#A67C2E]"
            />
            <span>Interrumpir al hablar</span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={autoListen}
              onChange={(e) => setAutoListen(e.target.checked)}
              className="accent-[#A67C2E]"
            />
            <span>Seguir escuchando automáticamente</span>
          </label>
        </div>
      </div>
    </div>
  );
}
