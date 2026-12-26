import { useState } from "react";
import {
  BookOpen,
  Check,
  MessageSquareText,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { DEVOTIONALS } from "../data/devotionals";
import type { ReadingSettings, SavedReflection } from "../types";

interface DevotionalViewProps {
  settings: ReadingSettings;
  completedIds: string[];
  onToggleComplete: (devotionalId: string) => void;
  reflections: SavedReflection[];
  onAddReflection: (
    title: string,
    content: string,
    reference: string
  ) => void;
  onUpdateReflection: (id: string, title: string, content: string) => void;
  onDeleteReflection: (id: string) => void;
  onAskInChat: (prompt: string) => void;
  onOpenProfile: () => void;
}

const HERO_IMAGE_PATH =
  "/src/assets/images/devotional_galilee_dawn_1797361168925.jpg";

export function DevotionalView({
  settings,
  completedIds,
  onToggleComplete,
  reflections,
  onAddReflection,
  onUpdateReflection,
  onDeleteReflection,
  onAskInChat,
  onOpenProfile,
}: DevotionalViewProps) {
  const [selectedId, setSelectedId] = useState(DEVOTIONALS[0].id);
  const [heroFailed, setHeroFailed] = useState(false);
  const [localHistoricalOpen, setLocalHistoricalOpen] = useState(
    settings.showHistoricalNotes
  );
  const [filter, setFilter] = useState<"all" | "personal" | "chat">("all");

  // New reflection composer state
  const [newTitle, setNewTitle] = useState("");
  const [newBody, setNewBody] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");

  const current =
    DEVOTIONALS.find((entry) => entry.id === selectedId) ?? DEVOTIONALS[0];
  const isCompleted = completedIds.includes(current.id);
  const showHistorical = localHistoricalOpen;

  const filteredReflections = reflections.filter((item) => {
    if (filter === "all") return true;
    return item.source === filter;
  });

  const handleAddSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const content = newBody.trim();
    if (!content) return;
    const title = newTitle.trim() || `Reflexión sobre ${current.reference}`;
    onAddReflection(title, content, current.reference);
    setNewTitle("");
    setNewBody("");
  };

  const startEdit = (item: SavedReflection) => {
    setEditingId(item.id);
    setEditTitle(item.title);
    setEditBody(item.content);
  };

  const saveEdit = (id: string) => {
    if (!editBody.trim()) return;
    onUpdateReflection(id, editTitle.trim() || "Reflexión", editBody.trim());
    setEditingId(null);
  };

  return (
    <section
      aria-label="Devocional y Reflexiones"
      className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8"
    >
      {/* Day Selector Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div
          role="tablist"
          aria-label="Seleccionar lectura diaria"
          className="flex items-center gap-1.5 p-1 rounded-xl bg-parchment border border-limestone overflow-x-auto"
        >
          {DEVOTIONALS.map((entry) => {
            const active = entry.id === current.id;
            return (
              <button
                key={entry.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedId(entry.id)}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? "bg-ivory text-ink shadow-xs"
                    : "text-umber hover:text-ink"
                }`}
              >
                {entry.dayLabel}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onOpenProfile}
          className="text-xs font-medium text-gold-deep hover:underline whitespace-nowrap"
        >
          Traducción activa: {settings.translation}
        </button>
      </div>

      {/* Main 2-column Editorial Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Daily Devotional Reading */}
        <article className="lg:col-span-7 bg-ivory border border-limestone rounded-2xl overflow-hidden">
          {/* Hero visual */}
          <div className="relative h-56 sm:h-68 bg-[#2C241B] overflow-hidden">
            {!heroFailed ? (
              <img
                src={HERO_IMAGE_PATH}
                alt="Amanecer sobre las colinas de piedra caliza y olivos del mar de Galilea"
                referrerPolicy="no-referrer"
                onError={() => setHeroFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-[#52432E] via-[#3A2F20] to-[#1F1A14]" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#1F1A14]/85 via-[#1F1A14]/35 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8 text-[#FAF7F2]">
              <p className="text-xs text-[#E8DBC4] tracking-wide">
                <span>{current.dateLabel}</span>
                <span aria-hidden="true" className="mx-2">
                  ·
                </span>
                <span>{current.location}</span>
                <span aria-hidden="true" className="mx-2">
                  ·
                </span>
                <span>{current.readTime}</span>
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-white mt-2 leading-tight [text-wrap:balance]">
                {current.title}
              </h1>
              <p className="text-sm text-[#EFE6D8] mt-1.5 max-w-xl">
                {current.subtitle}
              </p>
            </div>
          </div>

          {/* Reading body */}
          <div className="p-6 sm:p-8">
            {/* Scripture pull quote with top/bottom hairline dividers */}
            <div className="py-6 border-y border-hairline">
              <div className="flex items-center justify-between gap-2 text-xs text-stone mb-3">
                <span className="font-semibold text-gold-deep">
                  {current.reference}
                </span>
                <span>{settings.translation}</span>
              </div>
              <blockquote className="font-serif italic text-xl sm:text-2xl leading-relaxed text-ink">
                “{current.verses[settings.translation]}”
              </blockquote>
            </div>

            {/* Historical & archaeological note */}
            <div className="mt-6">
              <div className="flex items-center justify-between gap-4">
                <h2 className="text-xs font-semibold tracking-wider uppercase text-gold-deep">
                  Contexto histórico
                </h2>
                <button
                  type="button"
                  onClick={() => setLocalHistoricalOpen((prev) => !prev)}
                  className="text-xs font-medium text-umber hover:text-ink"
                >
                  {showHistorical ? "Ocultar nota" : "Ver nota histórica"}
                </button>
              </div>
              {showHistorical && (
                <div className="mt-3 p-4 sm:p-5 rounded-xl bg-alabaster border border-limestone">
                  <p className="font-serif text-lg font-semibold text-ink">
                    {current.historicalFactTitle}
                  </p>
                  <p
                    className={`${
                      settings.largeReadingFont ? "text-base" : "text-sm"
                    } leading-relaxed text-umber mt-2`}
                  >
                    {current.historicalFact}
                  </p>
                </div>
              )}
            </div>

            {/* Reflection prose */}
            <div className="mt-6 space-y-4 max-w-prose">
              {current.reflectionParagraphs.map((paragraph, idx) => (
                <p
                  key={idx}
                  className={`${
                    settings.largeReadingFont
                      ? "text-base sm:text-[17px]"
                      : "text-[15px]"
                  } leading-relaxed text-prose ${
                    idx === 0
                      ? "first-letter:font-serif first-letter:text-4xl first-letter:font-semibold first-letter:float-left first-letter:mr-2.5 first-letter:leading-none first-letter:text-gold-deep"
                      : ""
                  }`}
                >
                  {paragraph}
                </p>
              ))}
            </div>

            {/* Contemplative prompt */}
            <div className="mt-7 pt-6 border-t border-hairline">
              <p className="text-xs font-semibold tracking-wider uppercase text-stone">
                Pregunta para meditar
              </p>
              <p className="font-serif italic text-lg text-ink mt-2">
                {current.prayerPrompt}
              </p>
            </div>

            {/* Action bar */}
            <div className="mt-7 pt-5 border-t border-hairline flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onToggleComplete(current.id)}
                className={`min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap ${
                  isCompleted
                    ? "bg-gold-soft text-gold-deep border border-gold-line"
                    : "bg-gold text-accent-ink hover:opacity-90"
                }`}
              >
                <Check className="w-4 h-4" strokeWidth={2} />
                <span>
                  {isCompleted
                    ? "Lectura completada"
                    : "Marcar lectura completada"}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onAskInChat(
                    `Explícame con más detalle histórico el pasaje de ${current.reference} (${current.title}).`
                  )
                }
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-limestone bg-alabaster hover:border-gold-line text-sm font-medium text-ink flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <MessageSquareText className="w-4 h-4 text-gold-deep" />
                <span>Profundizar en el Chat</span>
              </button>
            </div>
          </div>
        </article>

        {/* Right: Personal Reflections Journal */}
        <aside className="lg:col-span-5 space-y-6">
          {/* Composer Card */}
          <form
            onSubmit={handleAddSubmit}
            className="p-6 rounded-2xl bg-ivory border border-limestone"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-serif text-2xl font-semibold text-ink">
                Tus reflexiones
              </h2>
              <span className="text-xs text-stone tabular-nums">
                {reflections.length} guardadas
              </span>
            </div>
            <p className="text-xs text-stone mt-1">
              Anota pensamientos sobre {current.reference} o guarda respuestas
              desde el Chat.
            </p>

            <div className="mt-4 space-y-3">
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={`Título breve (ej. Sobre ${current.reference})`}
                aria-label="Título de la reflexión"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-alabaster border border-limestone focus:border-gold focus:outline-none text-sm text-ink placeholder:text-stone"
              />
              <textarea
                rows={4}
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                placeholder="Escribe aquí tu reflexión personal o respuesta a la pregunta de hoy..."
                aria-label="Contenido de la reflexión"
                className="w-full px-3.5 py-2.5 rounded-xl bg-alabaster border border-limestone focus:border-gold focus:outline-none text-sm leading-relaxed text-ink placeholder:text-stone resize-y"
              />
              <button
                type="submit"
                disabled={!newBody.trim()}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-ink text-cta-ink hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium flex items-center justify-center gap-2 transition-opacity"
              >
                <Plus className="w-4 h-4" />
                <span>Guardar reflexión</span>
              </button>
            </div>
          </form>

          {/* Saved Reflections List */}
          <div className="p-6 rounded-2xl bg-ivory border border-limestone">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-hairline">
              <h3 className="font-serif text-xl font-semibold text-ink">
                Archivo personal
              </h3>

              <div className="flex items-center gap-1 p-1 rounded-lg bg-parchment">
                {(
                  [
                    { id: "all", label: "Todas" },
                    { id: "personal", label: "Mías" },
                    { id: "chat", label: "Del Chat" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                      filter === tab.id
                        ? "bg-ivory text-ink shadow-xs"
                        : "text-umber hover:text-ink"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredReflections.length === 0 ? (
              <div className="py-8 text-center">
                <BookOpen className="w-6 h-6 text-stone mx-auto mb-2" />
                <p className="text-sm text-umber">
                  Aún no hay reflexiones en esta vista.
                </p>
                <p className="text-xs text-stone mt-1">
                  Escribe una arriba o guarda un hallazgo desde FactosdeJesús
                  Chat.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-hairline">
                {filteredReflections.map((item) => {
                  const isEditing = editingId === item.id;
                  return (
                    <div key={item.id} className="py-4 first:pt-4 last:pb-1">
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-alabaster border border-limestone text-sm font-semibold text-ink"
                          />
                          <textarea
                            rows={3}
                            value={editBody}
                            onChange={(e) => setEditBody(e.target.value)}
                            className="w-full px-3 py-2 rounded-lg bg-alabaster border border-limestone text-sm text-prose"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => saveEdit(item.id)}
                              className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-gold text-accent-ink text-xs font-medium"
                            >
                              Guardar cambios
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium text-umber hover:bg-parchment"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-start justify-between gap-2">
                            <h4 className="text-sm font-semibold text-ink">
                              {item.title}
                            </h4>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => startEdit(item)}
                                aria-label={`Editar ${item.title}`}
                                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-stone hover:text-ink hover:bg-parchment transition-colors"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteReflection(item.id)}
                                aria-label={`Eliminar ${item.title}`}
                                className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-stone hover:text-danger-text hover:bg-danger-bg transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <p className="text-xs text-stone mt-1">
                            <span>{item.reference}</span>
                            <span aria-hidden="true" className="mx-1.5">
                              ·
                            </span>
                            <span>{item.translation}</span>
                            <span aria-hidden="true" className="mx-1.5">
                              ·
                            </span>
                            <span>
                              {item.source === "chat"
                                ? "Guardado del Chat"
                                : "Nota personal"}
                            </span>
                            <span aria-hidden="true" className="mx-1.5">
                              ·
                            </span>
                            <span className="tabular-nums">{item.createdAt}</span>
                          </p>

                          <p className="text-sm leading-relaxed text-prose mt-2 whitespace-pre-line">
                            {item.content}
                          </p>
                        </>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </section>
  );
}
