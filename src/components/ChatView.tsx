import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  AudioLines,
  Bookmark,
  Check,
  Copy,
  Loader2,
  Mic,
  RefreshCw,
  SlidersHorizontal,
  Square,
  Volume2,
  X,
} from "lucide-react";
import { INITIAL_STARTER_PROMPTS } from "../data/devotionals";
import { useTTSPlayer } from "../hooks/useTTSPlayer";
import { useVoiceRecorder } from "../hooks/useVoiceRecorder";
import type { ChatMessage, ReadingSettings, VoiceName } from "../types";
import { VOICE_OPTIONS } from "./VoiceModeModal";

interface ChatViewProps {
  messages: ChatMessage[];
  settings: ReadingSettings;
  isSending: boolean;
  errorMessage: string | null;
  onSendMessage: (content: string) => void;
  onRetryLast: () => void;
  onSaveToReflections: (message: ChatMessage) => void;
  savedMessageIds: string[];
  onOpenProfile: () => void;
  onUpdateSettings: (next: Partial<ReadingSettings>) => void;
  onOpenVoiceMode: () => void;
  isVoiceModeOpen: boolean;
}

function renderFormattedContent(content: string, largeFont: boolean) {
  const paragraphs = content
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return paragraphs.map((paragraph, idx) => {
    const lines = paragraph.split("\n").map((l) => l.trim());
    const isHeading =
      lines.length === 1 &&
      (lines[0].startsWith("### ") ||
        lines[0].startsWith("## ") ||
        (lines[0].endsWith(":") && lines[0].length < 48));

    if (isHeading) {
      const cleanHeading = lines[0].replace(/^#{2,3}\s*/, "").replace(/\*\*/g, "");
      return (
        <h3
          key={idx}
          className="font-serif text-xl font-semibold text-[#1F1A14] mt-5 mb-2 first:mt-0"
        >
          {cleanHeading}
        </h3>
      );
    }

    return (
      <p
        key={idx}
        className={`${
          largeFont ? "text-base sm:text-[17px]" : "text-[15px]"
        } leading-relaxed text-[#2C251D] mb-3.5 last:mb-0 whitespace-pre-line`}
      >
        {paragraph.replace(/\*\*/g, "")}
      </p>
    );
  });
}

export function ChatView({
  messages,
  settings,
  isSending,
  errorMessage,
  onSendMessage,
  onRetryLast,
  onSaveToReflections,
  savedMessageIds,
  onOpenProfile,
  onUpdateSettings,
  onOpenVoiceMode,
  isVoiceModeOpen,
}: ChatViewProps) {
  const [draft, setDraft] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const lastSpokenIdRef = useRef<string | null>(null);
  const wasSendingRef = useRef(false);

  const recorder = useVoiceRecorder();
  const tts = useTTSPlayer();
  const activeVoice: VoiceName = settings.voiceName || "Kore";

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, isSending]);

  // Stop inline audio/mic when entering full-screen Voice Mode
  useEffect(() => {
    if (isVoiceModeOpen) {
      recorder.cancelRecording();
      tts.stop();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isVoiceModeOpen]);

  // Auto-read newly finished assistant reply when autoReadReplies is enabled
  useEffect(() => {
    if (wasSendingRef.current && !isSending && settings.autoReadReplies && !isVoiceModeOpen) {
      const last = messages[messages.length - 1];
      if (last && last.role === "assistant" && last.id !== lastSpokenIdRef.current) {
        lastSpokenIdRef.current = last.id;
        void tts.speak(last.id, last.content, { voice: activeVoice });
      }
    }
    wasSendingRef.current = isSending;
  }, [activeVoice, isSending, isVoiceModeOpen, messages, settings.autoReadReplies, tts]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;
    onSendMessage(trimmed);
    setDraft("");
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      const trimmed = draft.trim();
      if (!trimmed || isSending) return;
      onSendMessage(trimmed);
      setDraft("");
    }
  };

  const handleCopy = async (msg: ChatMessage) => {
    try {
      await navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === msg.id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleToggleDictation = () => {
    if (recorder.isRecording) {
      recorder.stopRecording();
      return;
    }
    tts.stop();
    void recorder.startRecording({
      onTranscript: (text) => {
        setDraft((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
      },
    });
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  return (
    <section
      aria-label="FactosdeJesús Chat"
      className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Conversation Column */}
        <div className="lg:col-span-8 flex flex-col min-h-[calc(100vh-11rem)] bg-[#FDFBF7] border border-[#E5DDD0] rounded-2xl overflow-hidden">
          {/* Conversation header */}
          <div className="px-5 sm:px-7 py-4 border-b border-[#EAE2D6] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1F1A14] leading-tight">
                FactosdeJesús Chat
              </h1>
              <p className="text-xs sm:text-sm text-[#847868] mt-1">
                <span>Conversación bíblica e histórica</span>
                <span aria-hidden="true" className="mx-1.5">
                  ·
                </span>
                <span className="font-medium text-[#5C5246]">
                  {settings.translation}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenProfile}
              className="lg:hidden min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E5DDD0] text-xs font-medium text-[#5C5246] hover:text-[#1F1A14] hover:border-[#DFC99B] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Ajustes</span>
            </button>
          </div>

          {/* Scrollable message stream */}
          <div className="flex-1 px-5 sm:px-7 py-6 space-y-6 overflow-y-auto">
            {messages.length === 0 ? (
              <div className="py-4 sm:py-8">
                <p className="text-xs tracking-widest uppercase text-[#847868] font-medium">
                  Estudio guiado de los Evangelios
                </p>
                <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1F1A14] mt-2 max-w-xl [text-wrap:balance]">
                  Pregunta sobre la vida, el contexto y las palabras de Jesús
                </h2>
                <p className="text-[15px] leading-relaxed text-[#5C5246] mt-3 max-w-xl">
                  Explora datos históricos de Galilea y Judea en el siglo I, el
                  trasfondo de las parábolas y pasajes citados según tu
                  traducción activa ({settings.translation}).
                </p>

                <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {INITIAL_STARTER_PROMPTS.map((item) => (
                    <button
                      key={item.title}
                      type="button"
                      onClick={() => onSendMessage(item.question)}
                      className="p-4 rounded-xl bg-[#FAF7F2] border border-[#E5DDD0] hover:border-[#A67C2E] text-left transition-colors duration-150 flex flex-col justify-between gap-2"
                    >
                      <span className="text-sm font-semibold text-[#1F1A14]">
                        {item.title}
                      </span>
                      <span className="text-xs leading-relaxed text-[#5C5246]">
                        {item.question}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.role === "user";
                const isSaved = savedMessageIds.includes(msg.id);
                const isCopied = copiedId === msg.id;

                if (isUser) {
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl px-4 sm:px-5 py-3.5 bg-[#F3EDE2] text-[#1F1A14]">
                        <p
                          className={`${
                            settings.largeReadingFont ? "text-base" : "text-[15px]"
                          } leading-relaxed whitespace-pre-wrap`}
                        >
                          {msg.content}
                        </p>
                      </div>
                    </div>
                  );
                }

                return (
                  <article
                    key={msg.id}
                    className="py-5 border-t border-[#EAE2D6] first:border-t-0 first:pt-1"
                  >
                    <div className="flex items-center gap-2 text-xs text-[#847868] mb-3">
                      <span className="font-semibold text-[#805C1B]">
                        FactosdeJesús
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{msg.translation}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{msg.createdAt}</span>
                    </div>

                    <div className="max-w-prose">
                      {renderFormattedContent(
                        msg.content,
                        settings.largeReadingFont
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void tts.speak(msg.id, msg.content, {
                            voice: activeVoice,
                          })
                        }
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          tts.activeId === msg.id && (tts.isLoading || tts.isSpeaking)
                            ? "bg-[#1F1A14] text-[#FAF7F2]"
                            : "text-[#5C5246] hover:text-[#1F1A14] hover:bg-[#F3EDE2]"
                        }`}
                      >
                        {tts.activeId === msg.id && tts.isLoading ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Preparando voz...</span>
                          </>
                        ) : tts.activeId === msg.id && tts.isSpeaking ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>Detener</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Escuchar</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCopy(msg)}
                        className="min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium text-[#5C5246] hover:text-[#1F1A14] hover:bg-[#F3EDE2] flex items-center gap-1.5 transition-colors whitespace-nowrap"
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#805C1B]" />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        disabled={isSaved}
                        onClick={() => onSaveToReflections(msg)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                          isSaved
                            ? "bg-[#F5ECD8] text-[#805C1B]"
                            : "text-[#5C5246] hover:text-[#1F1A14] hover:bg-[#F3EDE2]"
                        }`}
                      >
                        {isSaved ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Guardado en Reflexiones</span>
                          </>
                        ) : (
                          <>
                            <Bookmark className="w-3.5 h-3.5" />
                            <span>Guardar en Reflexiones</span>
                          </>
                        )}
                      </button>
                    </div>
                  </article>
                );
              })
            )}

            {isSending &&
              messages[messages.length - 1]?.role !== "assistant" && (
                <div className="py-4 border-t border-[#EAE2D6]">
                  <p className="text-xs font-semibold text-[#805C1B] mb-2">
                    FactosdeJesús
                  </p>
                  <p className="text-sm text-[#847868]">
                    Consultando pasajes y contexto histórico...
                  </p>
                </div>
              )}

            {errorMessage && (
              <div
                role="alert"
                className="p-4 rounded-xl bg-[#FDF4F2] border border-[#E6C8C2] flex flex-wrap items-center justify-between gap-3"
              >
                <p className="text-sm text-[#7A2E24]">{errorMessage}</p>
                <button
                  type="button"
                  onClick={onRetryLast}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#7A2E24] text-white text-xs font-medium flex items-center gap-1.5 hover:bg-[#5E221A] transition-colors whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Reintentar</span>
                </button>
              </div>
            )}

            <div ref={bottomRef} />
          </div>

          {/* Composer */}
          <form
            onSubmit={handleSubmit}
            className="p-4 sm:px-7 sm:py-5 border-t border-[#EAE2D6] bg-[#FAF7F2]/80 space-y-2.5"
          >
            {(recorder.error || tts.error) && (
              <div
                role="alert"
                className="px-3.5 py-2 rounded-xl bg-[#FDF4F2] border border-[#E6C8C2] text-xs text-[#7A2E24] flex items-center justify-between gap-2"
              >
                <span>{recorder.error || tts.error}</span>
                <button
                  type="button"
                  onClick={() => {
                    recorder.clearError();
                    tts.clearError();
                  }}
                  aria-label="Cerrar aviso de voz"
                  className="p-1 rounded-md hover:bg-[#F5DDD9]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {tts.notice && !recorder.error && !tts.error && (
              <div className="px-3.5 py-2 rounded-xl bg-[#F5ECD8]/80 border border-[#DFC99B] text-xs text-[#805C1B] flex items-center justify-between gap-2">
                <span>{tts.notice}</span>
                <button
                  type="button"
                  onClick={() => tts.clearError()}
                  aria-label="Cerrar aviso"
                  className="p-1 rounded-md hover:bg-[#E8D6B0]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {recorder.isRecording ? (
              <div className="flex items-center gap-3 bg-[#1F1A14] text-[#FAF7F2] rounded-2xl px-4 py-2.5 min-h-[60px]">
                <button
                  type="button"
                  onClick={recorder.cancelRecording}
                  aria-label="Cancelar grabación"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>

                <div className="flex-1 flex items-center justify-center gap-1 overflow-hidden h-8" aria-label="Grabando audio">
                  {[0.3, 0.55, 0.85, 1, 0.7, 0.9, 0.5, 0.75, 0.4, 0.65, 0.95, 0.5].map(
                    (mult, idx) => (
                      <span
                        key={idx}
                        className="w-1 rounded-full bg-[#DFC99B] transition-all duration-75"
                        style={{
                          height: `${Math.max(4, Math.round(6 + recorder.audioLevel * 24 * mult))}px`,
                        }}
                      />
                    )
                  )}
                </div>

                <span className="text-xs font-medium tabular-nums text-[#DFC99B] shrink-0">
                  {formatDuration(recorder.durationSec)}
                </span>

                <button
                  type="button"
                  onClick={recorder.stopRecording}
                  aria-label="Detener y transcribir audio"
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#A67C2E] hover:bg-[#805C1B] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shrink-0"
                >
                  <Check className="w-4 h-4" />
                  <span>Listo</span>
                </button>
              </div>
            ) : (
              <div className="flex items-end gap-2 bg-[#FDFBF7] border border-[#DFD5C5] focus-within:border-[#A67C2E] rounded-2xl px-3.5 py-2 transition-colors">
                <textarea
                  rows={1}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    recorder.isTranscribing
                      ? "Transcribiendo tu mensaje de voz..."
                      : "Escribe o habla una pregunta sobre Jesús..."
                  }
                  disabled={recorder.isTranscribing}
                  aria-label="Escribe tu consulta para FactosdeJesús"
                  className="flex-1 bg-transparent resize-none text-[15px] text-[#1F1A14] placeholder:text-[#968978] focus:outline-none py-2 px-1 max-h-32 disabled:opacity-70"
                />

                <button
                  type="button"
                  onClick={handleToggleDictation}
                  disabled={isSending || recorder.isTranscribing}
                  aria-label="Dictar pregunta con micrófono"
                  title="Hablar con el micrófono"
                  className="min-h-[42px] min-w-[42px] rounded-xl text-[#5C5246] hover:text-[#1F1A14] hover:bg-[#F3EDE2] disabled:opacity-40 flex items-center justify-center transition-colors shrink-0"
                >
                  {recorder.isTranscribing ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#805C1B]" />
                  ) : (
                    <Mic className="w-5 h-5" strokeWidth={1.75} />
                  )}
                </button>

                {draft.trim() ? (
                  <button
                    type="submit"
                    disabled={!draft.trim() || isSending}
                    aria-label="Enviar consulta"
                    className="min-h-[42px] min-w-[42px] rounded-xl bg-[#A67C2E] text-white hover:bg-[#805C1B] disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center transition-colors shrink-0"
                  >
                    <ArrowUp className="w-5 h-5" strokeWidth={2} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onOpenVoiceMode}
                    disabled={isSending || recorder.isTranscribing}
                    aria-label="Iniciar conversación por voz"
                    title="Modo voz (hablar y escuchar)"
                    className="min-h-[42px] min-w-[42px] rounded-xl bg-[#1F1A14] text-[#FAF7F2] hover:bg-[#332B22] disabled:opacity-40 flex items-center justify-center transition-colors shrink-0"
                  >
                    <AudioLines className="w-5 h-5" strokeWidth={1.85} />
                  </button>
                )}
              </div>
            )}
          </form>
        </div>

        {/* Desktop Study Context Rail */}
        <aside className="hidden lg:flex lg:col-span-4 flex-col gap-6">
          <div className="p-6 rounded-2xl bg-[#FDFBF7] border border-[#E5DDD0]">
            <h2 className="font-serif text-xl font-semibold text-[#1F1A14]">
              Preferencias de estudio
            </h2>
            <p className="text-xs text-[#847868] mt-1">
              Sincronizadas desde Perfil y Ajustes
            </p>

            <dl className="mt-5 divide-y divide-[#EAE2D6] text-sm">
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-[#5C5246]">Traducción bíblica</dt>
                <dd className="font-semibold text-[#1F1A14]">
                  {settings.translation}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-[#5C5246]">Contexto histórico</dt>
                <dd className="font-medium text-[#1F1A14]">
                  {settings.showHistoricalNotes ? "Activado" : "Oculto"}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-[#5C5246]">Citas verificadas</dt>
                <dd className="font-medium text-[#1F1A14]">
                  {settings.includeScriptureRefs ? "Activadas" : "Narrativas"}
                </dd>
              </div>
              <div className="py-3 flex items-center justify-between gap-4">
                <dt className="text-[#5C5246]">Voz del asistente</dt>
                <dd>
                  <select
                    aria-label="Voz del asistente"
                    value={activeVoice}
                    onChange={(e) =>
                      onUpdateSettings({ voiceName: e.target.value as VoiceName })
                    }
                    className="px-2 py-1 rounded-lg bg-[#FAF7F2] border border-[#E5DDD0] text-xs font-semibold text-[#1F1A14] focus:border-[#A67C2E] focus:outline-none"
                  >
                    {VOICE_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </dd>
              </div>
            </dl>

            <div className="mt-4 space-y-2">
              <button
                type="button"
                onClick={onOpenVoiceMode}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#1F1A14] hover:bg-[#332B22] text-[#FAF7F2] text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <AudioLines className="w-4 h-4 text-[#DFC99B]" />
                <span>Conversar por voz</span>
              </button>
              <button
                type="button"
                onClick={onOpenProfile}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-[#DFC99B] bg-[#F5ECD8]/50 hover:bg-[#F5ECD8] text-xs font-semibold text-[#805C1B] transition-colors"
              >
                Cambiar traducción o preferencias
              </button>
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-[#FDFBF7] border border-[#E5DDD0]">
            <h2 className="font-serif text-xl font-semibold text-[#1F1A14]">
              Temas sugeridos
            </h2>
            <div className="mt-4 divide-y divide-[#EAE2D6]">
              {INITIAL_STARTER_PROMPTS.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  disabled={isSending}
                  onClick={() => onSendMessage(item.question)}
                  className="w-full py-3 text-left group disabled:opacity-50"
                >
                  <p className="text-sm font-medium text-[#1F1A14] group-hover:text-[#805C1B] transition-colors">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#847868] mt-1 line-clamp-2">
                    {item.question}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
