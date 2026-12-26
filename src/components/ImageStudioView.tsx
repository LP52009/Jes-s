import { useEffect, useRef, useState } from "react";
import {
  Check,
  Clock,
  Download,
  ImagePlus,
  Loader2,
  Maximize2,
  RefreshCw,
  Share2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";

interface StyleOption {
  id: string;
  label: string;
  subtitle: string;
  promptSuffix: string;
}

const STYLE_OPTIONS: StyleOption[] = [
  {
    id: "photorealistic",
    label: "100% Realista",
    subtitle: "Fotografía natural 35mm",
    promptSuffix:
      "ultra-photorealistic documentary photograph, shot on 35mm lens, natural golden-hour daylight, crisp authentic textures, real skin and stone details, zero artificial look, unedited realism, high dynamic range",
  },
  {
    id: "cinema",
    label: "Cine histórico",
    subtitle: "Luz épica anamórfica",
    promptSuffix:
      "cinematic historical film still, dramatic natural backlighting, anamorphic lens depth of field, atmospheric dust motes, authentic first-century textures, muted earthy film grading",
  },
  {
    id: "oil",
    label: "Óleo clásico",
    subtitle: "Pintura renacentista",
    promptSuffix:
      "classical museum oil painting on linen canvas, warm chiaroscuro lighting, fine visible brushstrokes, Renaissance master composition, golden ochre and deep umber palette",
  },
  {
    id: "watercolor",
    label: "Acuarela",
    subtitle: "Tonos cálidos sobre papel",
    promptSuffix:
      "hand-painted warm watercolor illustration on textured cotton paper, soft luminous washes, delicate ink line accents, serene golden and olive tones",
  },
  {
    id: "editorial",
    label: "Ilustración editorial",
    subtitle: "Estilo libro de estudio",
    promptSuffix:
      "refined warm editorial book illustration, clean hand-crafted shapes, subtle grain texture, balanced serene composition, parchment gold and deep walnut palette",
  },
  {
    id: "engraving",
    label: "Grabado antiguo",
    subtitle: "Tinta sepia en pergamino",
    promptSuffix:
      "vintage sepia etching engraving on aged cream parchment, intricate cross-hatching line art, historic museum print quality, timeless biblical atlas aesthetic",
  },
  {
    id: "stained_glass",
    label: "Vitral luminoso",
    subtitle: "Luz solar y color sacro",
    promptSuffix:
      "authentic cathedral stained glass window art, rich amber sapphire and emerald glass pieces with lead outlines, glowing sunlight streaming through",
  },
  {
    id: "minimalist",
    label: "Minimalista",
    subtitle: "Serena y moderna",
    promptSuffix:
      "serene minimalist fine art composition, generous negative space, warm sand ivory and soft gold tones, calm natural light, peaceful modern aesthetic",
  },
];

interface RatioOption {
  id: string;
  label: string;
  width: number;
  height: number;
  aspectClass: string;
}

const RATIO_OPTIONS: RatioOption[] = [
  { id: "1:1", label: "Cuadrada (1:1)", width: 1024, height: 1024, aspectClass: "aspect-square" },
  { id: "4:5", label: "Vertical (4:5)", width: 896, height: 1120, aspectClass: "aspect-[4/5]" },
  { id: "9:16", label: "Historia (9:16)", width: 720, height: 1280, aspectClass: "aspect-[9/16]" },
  { id: "16:9", label: "Panorámica (16:9)", width: 1280, height: 720, aspectClass: "aspect-video" },
];

const STARTER_IDEAS = [
  {
    title: "Amanecer en Galilea",
    prompt: "Barca antigua de madera en la orilla del mar de Galilea al amanecer con neblina suave y montañas al fondo",
  },
  {
    title: "Olivos de Getsemaní",
    prompt: "Árboles de olivo milenarios en el huerto de Getsemaní con rayos de sol entre las ramas y suelo de piedra caliza",
  },
  {
    title: "Calle de Jerusalén siglo I",
    prompt: "Calle estrecha empedrada de la Jerusalén antigua del siglo I con casas de piedra clara, ánforas de barro y luz de tarde",
  },
  {
    title: "Lámpara y pan galileo",
    prompt: "Mesa rústica de madera con pan sin levadura, una lámpara de aceite de arcilla encendida y espigas de trigo junto a una ventana de piedra",
  },
];

interface GeneratedImage {
  id: string;
  prompt: string;
  enhancedPrompt: string;
  styleLabel: string;
  styleId: string;
  ratioId: string;
  aspectClass: string;
  seed: number;
  objectUrl: string;
  blob: Blob;
  createdAt: string;
}

// Keep generated images alive across screen switches within the session
let sessionGalleryCache: GeneratedImage[] = [];

function parseRetrySeconds(rawBody: string, headerVal: string | null): number {
  if (headerVal) {
    const parsed = Number.parseInt(headerVal, 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  const match = rawBody.match(/retry\s+after\s+(\d+)\s*s/i);
  if (match) {
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 45;
}

function slugifyFilename(text: string): string {
  const clean = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 36);
  return clean || "imagen";
}

interface ImageStudioViewProps {
  initialPrompt?: string;
  onConsumeInitialPrompt?: () => void;
}

export function ImageStudioView({
  initialPrompt,
  onConsumeInitialPrompt,
}: ImageStudioViewProps) {
  const [prompt, setPrompt] = useState(initialPrompt ?? "");
  const [styleId, setStyleId] = useState("photorealistic");
  const [ratioId, setRatioId] = useState("1:1");
  const [enhancePrompt, setEnhancePrompt] = useState(true);
  const [isGenerating, setIsGenerating] = useState(false);
  const [statusLabel, setStatusLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [gallery, setGallery] = useState<GeneratedImage[]>(
    () => sessionGalleryCache
  );
  const [previewItem, setPreviewItem] = useState<GeneratedImage | null>(null);
  const [downloadedId, setDownloadedId] = useState<string | null>(null);

  const outputRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    sessionGalleryCache = gallery;
  }, [gallery]);

  useEffect(() => {
    if (initialPrompt && initialPrompt.trim()) {
      setPrompt(initialPrompt.trim());
      onConsumeInitialPrompt?.();
    }
  }, [initialPrompt, onConsumeInitialPrompt]);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const id = window.setInterval(() => {
      setCooldownSec((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [cooldownSec]);

  useEffect(() => {
    if (!previewItem) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPreviewItem(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewItem]);

  const activeStyle =
    STYLE_OPTIONS.find((s) => s.id === styleId) ?? STYLE_OPTIONS[0];
  const activeRatio =
    RATIO_OPTIONS.find((r) => r.id === ratioId) ?? RATIO_OPTIONS[0];

  const generateImage = async (
    rawInput: string,
    selectedStyleId = styleId,
    selectedRatioId = ratioId,
    forcedSeed?: number
  ) => {
    const trimmed = rawInput.trim();
    if (!trimmed || isGenerating) return;
    if (cooldownSec > 0) {
      setError(`Espera ${cooldownSec}s antes de generar la siguiente imagen gratuita.`);
      return;
    }

    const style =
      STYLE_OPTIONS.find((s) => s.id === selectedStyleId) ?? STYLE_OPTIONS[0];
    const ratio =
      RATIO_OPTIONS.find((r) => r.id === selectedRatioId) ?? RATIO_OPTIONS[0];

    setIsGenerating(true);
    setError(null);
    setStatusLabel(
      enhancePrompt
        ? "Preparando detalles visuales e históricos..."
        : "Generando imagen..."
    );

    // Ensure mobile users immediately see the loading card in the gallery column
    window.setTimeout(() => {
      outputRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 60);

    try {
      let finalPrompt = `${trimmed}, ${style.promptSuffix}`;

      if (enhancePrompt) {
        try {
          const enhanceRes = await fetch("/api/enhance-image-prompt", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              prompt: trimmed,
              stylePrompt: style.promptSuffix,
            }),
          });
          if (enhanceRes.ok) {
            const payload = (await enhanceRes.json()) as {
              enhancedPrompt?: string;
            };
            if (payload.enhancedPrompt?.trim()) {
              finalPrompt = payload.enhancedPrompt.trim();
            }
          }
        } catch {
          // Graceful fallback to direct prompt + style tags
        }
      }

      setStatusLabel(`Creando imagen (${style.label})...`);
      const seed = forcedSeed ?? Math.floor(Math.random() * 9_000_000) + 1000;
      const encoded = encodeURIComponent(finalPrompt.slice(0, 600));
      const imageUrl = `https://image.pollinations.ai/prompt/${encoded}?width=${ratio.width}&height=${ratio.height}&nologo=true&seed=${seed}`;

      const response = await fetch(imageUrl, {
        method: "GET",
        signal: AbortSignal.timeout(40000),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        if (response.status === 402 || response.status === 429) {
          const waitSec = parseRetrySeconds(
            text,
            response.headers.get("retry-after")
          );
          setCooldownSec(waitSec);
          throw new Error(
            `El generador gratuito permite 1 imagen cada 45 segundos. Espera ${waitSec}s e inténtalo de nuevo.`
          );
        }
        throw new Error(
          "No se pudo generar la imagen en este momento. Inténtalo de nuevo."
        );
      }

      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.startsWith("image/")) {
        throw new Error("El servicio no devolvió una imagen válida.");
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);

      const newItem: GeneratedImage = {
        id: `img-${Date.now()}`,
        prompt: trimmed,
        enhancedPrompt: finalPrompt,
        styleLabel: style.label,
        styleId: style.id,
        ratioId: ratio.id,
        aspectClass: ratio.aspectClass,
        seed,
        objectUrl,
        blob,
        createdAt: new Date().toLocaleTimeString("es-ES", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      setGallery((prev) => [newItem, ...prev]);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Ocurrió un error al generar la imagen.";
      setError(msg);
    } finally {
      setIsGenerating(false);
      setStatusLabel("");
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void generateImage(prompt);
  };

  const handleDownload = (item: GeneratedImage) => {
    const ext = item.blob.type.includes("png") ? "png" : "jpg";
    const filename = `factosdejesus-${slugifyFilename(item.prompt)}-${item.styleId}.${ext}`;
    const link = document.createElement("a");
    link.href = item.objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    setDownloadedId(item.id);
    window.setTimeout(() => {
      setDownloadedId((prev) => (prev === item.id ? null : prev));
    }, 2000);
  };

  const handleShare = async (item: GeneratedImage) => {
    try {
      const ext = item.blob.type.includes("png") ? "png" : "jpg";
      const file = new File(
        [item.blob],
        `factosdejesus-${slugifyFilename(item.prompt)}.${ext}`,
        { type: item.blob.type || "image/jpeg" }
      );
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: "FactosdeJesús",
          text: item.prompt,
          files: [file],
        });
        return;
      }
      handleDownload(item);
    } catch {
      // Share cancelled
    }
  };

  const handleDelete = (item: GeneratedImage) => {
    URL.revokeObjectURL(item.objectUrl);
    setGallery((prev) => prev.filter((entry) => entry.id !== item.id));
    if (previewItem?.id === item.id) {
      setPreviewItem(null);
    }
  };

  return (
    <section
      aria-label="Generador de imágenes"
      className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8"
    >
      {/* Header */}
      <header className="mb-6 sm:mb-8">
        <p className="text-xs tracking-widest uppercase text-stone font-medium">
          Estudio visual gratuito
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink mt-1.5 [text-wrap:balance]">
          Generador de imágenes
        </h1>
        <p className="text-sm text-umber mt-1.5 max-w-2xl">
          Crea escenas bíblicas, históricas o creativas en modo{" "}
          <strong className="text-ink">100% realista</strong> o elige otro
          estilo visual. Todas se pueden descargar directo a tu celular o PC.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        {/* Controls Column */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-2xl bg-ivory border border-limestone p-5 sm:p-6 space-y-6"
        >
          {/* Prompt */}
          <div>
            <label
              htmlFor="image-prompt"
              className="text-xs font-semibold tracking-wider uppercase text-gold-deep block mb-2"
            >
              Describe tu imagen
            </label>
            <textarea
              id="image-prompt"
              rows={3}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Ej: Un camino de piedra entre olivos al atardecer cerca de Nazaret, con luz cálida y cielo despejado..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-alabaster border border-inputline focus:border-gold focus:outline-none text-sm leading-relaxed text-ink placeholder:text-stone resize-y"
            />
          </div>

          {/* Style Picker */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-semibold tracking-wider uppercase text-gold-deep">
                Diseño / Estilo
              </span>
              <span className="text-xs text-stone">{activeStyle.label}</span>
            </div>

            <div
              role="radiogroup"
              aria-label="Seleccionar estilo de imagen"
              className="grid grid-cols-2 gap-2"
            >
              {STYLE_OPTIONS.map((style) => {
                const selected = style.id === styleId;
                return (
                  <button
                    key={style.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setStyleId(style.id)}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      selected
                        ? "bg-gold-soft/75 border-gold text-ink"
                        : "bg-alabaster border-limestone hover:border-gold-line text-umber"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-ink truncate">
                        {style.label}
                      </span>
                      {selected && (
                        <Check
                          className="w-3.5 h-3.5 text-gold-deep shrink-0"
                          strokeWidth={2.5}
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-stone truncate mt-0.5">
                      {style.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Aspect Ratio */}
          <div>
            <span className="text-xs font-semibold tracking-wider uppercase text-gold-deep block mb-2.5">
              Formato
            </span>
            <div className="grid grid-cols-2 gap-2">
              {RATIO_OPTIONS.map((ratio) => {
                const selected = ratio.id === ratioId;
                return (
                  <button
                    key={ratio.id}
                    type="button"
                    onClick={() => setRatioId(ratio.id)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                      selected
                        ? "bg-ink text-cta-ink border-ink"
                        : "bg-alabaster border-limestone text-umber hover:text-ink hover:border-gold-line"
                    }`}
                  >
                    {ratio.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Prompt enhancer toggle */}
          <label className="flex items-center gap-2.5 text-xs text-umber cursor-pointer select-none">
            <input
              type="checkbox"
              checked={enhancePrompt}
              onChange={(e) => setEnhancePrompt(e.target.checked)}
              className="accent-gold"
            />
            <span>Enriquecer detalles visuales e históricos automáticamente</span>
          </label>

          {/* Error / Cooldown */}
          {error && (
            <div
              role="alert"
              className="p-3 rounded-xl bg-danger-bg border border-danger-border text-xs text-danger-text flex items-start justify-between gap-2"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Cerrar error"
                className="p-0.5 hover:opacity-80 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            disabled={!prompt.trim() || isGenerating || cooldownSec > 0}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-gold text-accent-ink hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed text-sm font-semibold flex items-center justify-center gap-2 transition-opacity"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{statusLabel || "Generando..."}</span>
              </>
            ) : cooldownSec > 0 ? (
              <>
                <Clock className="w-4 h-4" />
                <span className="tabular-nums">
                  Disponible en {cooldownSec}s
                </span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Generar imagen</span>
              </>
            )}
          </button>

          <p className="text-[11px] text-stone leading-relaxed">
            Sin clave de pago: usa generación gratuita directa desde tu
            navegador (aprox. 1 imagen cada 45 segundos por red).
          </p>
        </form>

        {/* Gallery / Output Column */}
        <div ref={outputRef} className="lg:col-span-7 space-y-6">
          {error && (
            <div
              role="alert"
              className="lg:hidden p-3.5 rounded-xl bg-danger-bg border border-danger-border text-xs text-danger-text flex items-start justify-between gap-2"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                aria-label="Cerrar aviso"
                className="p-0.5 hover:opacity-80 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {/* Quick starter ideas when empty */}
          {gallery.length === 0 && !isGenerating && (
            <div className="rounded-2xl bg-ivory border border-limestone p-6 sm:p-8">
              <div className="flex items-center gap-3 mb-4">
                <span className="w-10 h-10 rounded-xl bg-gold-soft border border-gold-line text-gold-deep flex items-center justify-center shrink-0">
                  <ImagePlus className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-serif text-2xl font-semibold text-ink leading-tight">
                    Tu galería aparecerá aquí
                  </h2>
                  <p className="text-xs text-stone">
                    Toca una escena para generarla al instante o escribe tu propia idea
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
                {STARTER_IDEAS.map((idea) => (
                  <button
                    key={idea.title}
                    type="button"
                    disabled={isGenerating}
                    onClick={() => {
                      setPrompt(idea.prompt);
                      void generateImage(idea.prompt);
                    }}
                    className="group p-4 rounded-xl bg-alabaster border border-limestone hover:border-gold hover:bg-gold-soft/35 text-left transition-colors disabled:opacity-50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-ink">
                        {idea.title}
                      </p>
                      <Sparkles className="w-3.5 h-3.5 text-gold-deep shrink-0 opacity-75 group-hover:opacity-100" />
                    </div>
                    <p className="text-xs text-stone mt-1 line-clamp-2 leading-relaxed">
                      {idea.prompt}
                    </p>
                    <p className="text-[11px] font-medium text-gold-deep mt-2">
                      Toca para generar ahora
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Generating skeleton card */}
          {isGenerating && (
            <div className="rounded-2xl bg-ivory border border-gold-line p-5">
              <div
                className={`w-full max-w-md mx-auto ${activeRatio.aspectClass} rounded-xl bg-parchment flex flex-col items-center justify-center gap-3 text-center p-6 animate-pulse`}
              >
                <Loader2 className="w-8 h-8 text-gold-deep animate-spin" />
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {statusLabel || "Creando tu imagen..."}
                  </p>
                  <p className="text-xs text-stone mt-1">
                    {activeStyle.label} · {activeRatio.label}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Generated images */}
          {gallery.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl bg-ivory border border-limestone overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setPreviewItem(item)}
                aria-label={`Ampliar imagen: ${item.prompt}`}
                className="relative group block w-full bg-parchment overflow-hidden"
              >
                <img
                  src={item.objectUrl}
                  alt={item.prompt}
                  className="w-full max-h-[540px] object-contain mx-auto"
                />
                <span className="absolute top-3 right-3 w-9 h-9 rounded-xl bg-black/55 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Maximize2 className="w-4 h-4" />
                </span>
              </button>

              <div className="p-4 sm:p-5 border-t border-hairline space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-gold-deep">
                      {item.styleLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.ratioId}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{item.createdAt}</span>
                  </div>
                </div>

                <p className="text-sm text-prose leading-relaxed">
                  {item.prompt}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleDownload(item)}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-gold text-accent-ink hover:opacity-90 text-xs font-semibold flex items-center gap-1.5 transition-opacity"
                  >
                    {downloadedId === item.id ? (
                      <>
                        <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                        <span>Descargada</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" strokeWidth={2} />
                        <span>Descargar imagen</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShare(item)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-limestone bg-alabaster hover:border-gold-line text-xs font-medium text-ink flex items-center gap-1.5 transition-colors"
                  >
                    <Share2 className="w-3.5 h-3.5 text-gold-deep" />
                    <span>Compartir</span>
                  </button>

                  <button
                    type="button"
                    disabled={isGenerating || cooldownSec > 0}
                    onClick={() =>
                      void generateImage(
                        item.prompt,
                        item.styleId,
                        item.ratioId
                      )
                    }
                    className="min-h-[40px] px-3.5 py-2 rounded-xl border border-limestone bg-alabaster hover:border-gold-line text-xs font-medium text-ink disabled:opacity-45 flex items-center gap-1.5 transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-gold-deep" />
                    <span>Variación</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(item)}
                    aria-label="Eliminar imagen"
                    className="min-h-[40px] min-w-[40px] ml-auto rounded-xl text-stone hover:text-danger-text hover:bg-danger-bg flex items-center justify-center transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      {/* Fullscreen Preview Lightbox */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Vista previa de imagen"
          onClick={() => setPreviewItem(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs p-4 sm:p-8 flex flex-col items-center justify-center gap-4"
        >
          <button
            type="button"
            onClick={() => setPreviewItem(null)}
            aria-label="Cerrar vista previa"
            className="absolute top-4 right-4 min-h-[42px] min-w-[42px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>

          <img
            src={previewItem.objectUrl}
            alt={previewItem.prompt}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[78vh] max-w-full rounded-xl shadow-2xl object-contain"
          />

          <div
            onClick={(e) => e.stopPropagation()}
            className="flex flex-wrap items-center justify-center gap-3"
          >
            <button
              type="button"
              onClick={() => handleDownload(previewItem)}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-gold text-accent-ink text-xs font-semibold flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Descargar imagen</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShare(previewItem)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <Share2 className="w-4 h-4" />
              <span>Compartir</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
