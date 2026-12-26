import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  Share,
  Smartphone,
  WifiOff,
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { usePWAInstall } from "../hooks/usePWAInstall";

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-ink text-cta-ink border border-gold-line/60 px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-gold-deep shrink-0" />
      <span>Modo sin conexión — usando lecturas guardadas</span>
    </div>
  );
}

const PUBLIC_APP_URL = "https://jes-s.onrender.com";

function getInstallContext() {
  if (typeof window === "undefined") {
    return {
      isEmbedded: false,
      isInAppBrowser: false,
      installUrl: PUBLIC_APP_URL,
    };
  }
  const host = window.location.hostname || "";
  const isPreviewHost =
    host.includes("ais-dev-") ||
    host.includes("ais-pre-") ||
    host === "localhost" ||
    host === "127.0.0.1";
  let isEmbedded = false;
  try {
    isEmbedded = window.self !== window.top;
  } catch {
    isEmbedded = true;
  }
  const ua = window.navigator.userAgent || "";
  const isInAppBrowser =
    /Instagram|FBAN|FBAV|WhatsApp|Line\/|TikTok|Snapchat|WebView|; wv\)/i.test(
      ua
    );
  const installUrl = isPreviewHost
    ? PUBLIC_APP_URL
    : window.location.origin || PUBLIC_APP_URL;

  return { isEmbedded, isInAppBrowser, installUrl };
}

interface DirectInstallGuideProps {
  compact?: boolean;
}

function DirectInstallGuide({ compact = false }: DirectInstallGuideProps) {
  const { isInstallable, isInstalled, isIOS, isMobile, install } =
    usePWAInstall();
  const [shared, setShared] = useState(false);
  const [copied, setCopied] = useState(false);

  const { isEmbedded, isInAppBrowser, installUrl } = getInstallContext();

  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: "FactosdeJesús",
          text: "Abre e instala FactosdeJesús en tu celular",
          url: installUrl,
        });
        setShared(true);
        window.setTimeout(() => setShared(false), 1800);
        return;
      }
      await navigator.clipboard.writeText(installUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // User cancelled share or clipboard unavailable
    }
  };

  return (
    <div className={compact ? "space-y-4" : "space-y-4"}>
      <div className="flex items-center gap-3.5">
        <img
          src="/pwa-192x192.png"
          alt="Icono de FactosdeJesús"
          className="w-14 h-14 rounded-2xl border border-gold-line shrink-0"
        />
        <div className="min-w-0">
          <p className="font-serif text-2xl font-semibold text-ink leading-tight">
            FactosdeJesús
          </p>
          <p className="text-xs text-stone mt-0.5">
            Se instala desde tu navegador (no descarga un archivo APK)
          </p>
        </div>
      </div>

      {isInstalled ? (
        <div className="rounded-xl bg-gold-soft/75 border border-gold-line p-4 flex items-center gap-2.5 text-sm font-medium text-gold-deep">
          <Check className="w-4 h-4 shrink-0" />
          <span>Ya tienes FactosdeJesús instalada en este dispositivo.</span>
        </div>
      ) : isInstallable ? (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => void install()}
            className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-gold text-accent-ink hover:opacity-90 text-sm font-semibold flex items-center justify-center gap-2 transition-opacity"
          >
            <Download className="w-4 h-4" strokeWidth={2.2} />
            <span>Instalar en este dispositivo</span>
          </button>
          <p className="text-xs text-stone text-center">
            Se agregará directo a tu pantalla de inicio sin escanear nada.
          </p>
        </div>
      ) : isEmbedded ? (
        <div className="rounded-xl bg-gold-soft/70 border border-gold-line p-4 text-xs sm:text-[13px] text-umber space-y-3">
          <p className="font-semibold text-ink">
            Estás en la vista previa — ábrela en el navegador para instalarla
          </p>
          <p className="leading-relaxed">
            Los navegadores bloquean la instalación cuando la página está dentro
            de una vista previa. Ábrela afuera y te aparecerá la opción de
            instalar al tiro:
          </p>
          <a
            href={installUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gold text-accent-ink hover:opacity-90 text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-opacity"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Abrir {installUrl.replace(/^https?:\/\//, "")}</span>
          </a>
        </div>
      ) : isInAppBrowser ? (
        <div className="rounded-xl bg-gold-soft/70 border border-gold-line p-4 text-xs sm:text-[13px] text-umber space-y-2.5">
          <p className="font-semibold text-ink">
            Ábrela en Chrome o Safari para instalarla
          </p>
          <p className="leading-relaxed">
            Los navegadores internos (como WhatsApp o Instagram) no permiten
            instalar apps. Toca el menú <strong className="text-ink">⋮</strong> o{" "}
            <strong className="text-ink">Compartir</strong> y elige{" "}
            <strong className="text-ink">Abrir en Chrome / Safari</strong>.
          </p>
        </div>
      ) : (
        <div className="rounded-xl bg-alabaster border border-hairline p-4 text-xs sm:text-[13px] text-umber space-y-2.5">
          {isIOS ? (
            <>
              <p className="font-semibold text-ink">
                Instalación en iPhone / iPad (Safari):
              </p>
              <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                <li>
                  Toca{" "}
                  <span className="inline-flex items-center gap-1 font-semibold text-ink">
                    Compartir <Share className="w-3.5 h-3.5" />
                  </span>{" "}
                  en la barra inferior de Safari.
                </li>
                <li>
                  Desliza y toca{" "}
                  <strong className="text-ink">Agregar a inicio</strong> →{" "}
                  <strong className="text-ink">Agregar</strong>.
                </li>
              </ol>
            </>
          ) : isMobile ? (
            <>
              <p className="font-semibold text-ink">
                Instalación en Android (Chrome):
              </p>
              <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                <li>
                  Toca los 3 puntos <strong className="text-ink">⋮</strong>{" "}
                  arriba a la derecha en Chrome.
                </li>
                <li>
                  Toca{" "}
                  <strong className="text-ink">Instalar aplicación</strong> o{" "}
                  <strong className="text-ink">
                    Agregar a pantalla principal
                  </strong>
                  .
                </li>
              </ol>
              <p className="text-[11px] text-stone pt-1">
                (Si no aparece en Chrome, asegúrate de no estar en modo incógnito
                ni dentro de WhatsApp/Instagram.)
              </p>
            </>
          ) : (
            <>
              <p className="font-semibold text-ink">
                Instalación directa en PC (Chrome / Edge):
              </p>
              <p className="leading-relaxed">
                Haz clic en el ícono de{" "}
                <strong className="text-ink">Instalar FactosdeJesús</strong> a
                la derecha de la barra de direcciones (o abre el menú{" "}
                <strong className="text-ink">⋮ → Instalar</strong>).
              </p>
            </>
          )}
        </div>
      )}

      {!isInstalled && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleShare()}
            className="flex-1 min-h-[42px] px-4 py-2 rounded-xl border border-limestone bg-alabaster hover:border-gold-line text-xs font-semibold text-ink flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            {shared ? (
              <>
                <Check className="w-3.5 h-3.5 text-gold-deep" />
                <span>Compartido</span>
              </>
            ) : copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-gold-deep" />
                <span>Enlace copiado</span>
              </>
            ) : (
              <>
                <Share className="w-3.5 h-3.5 text-gold-deep" />
                <span>Copiar / compartir enlace</span>
              </>
            )}
          </button>

          {!isEmbedded && (
            <a
              href={installUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-limestone bg-alabaster hover:border-gold-line text-xs font-medium text-umber hover:text-ink flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir afuera</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
}

interface AppQRPanelProps {
  compact?: boolean;
  mode?: "both" | "qr";
}

export function AppQRPanel({ compact = false, mode = "both" }: AppQRPanelProps) {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [appUrl, setAppUrl] = useState(PUBLIC_APP_URL);
  const [copied, setCopied] = useState(false);
  const qrWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setAppUrl(getInstallContext().installUrl);
  }, []);

  const normalizedUrl = appUrl.trim() || PUBLIC_APP_URL;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(normalizedUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handleDownloadQR = () => {
    const svg = qrWrapperRef.current?.querySelector("svg");
    if (!svg) return;

    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svg);
    const svgBlob = new Blob([svgString], {
      type: "image/svg+xml;charset=utf-8",
    });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const size = 640;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, size, size);
        ctx.drawImage(img, 48, 48, size - 96, size - 96);
        const pngUrl = canvas.toDataURL("image/png");
        const link = document.createElement("a");
        link.href = pngUrl;
        link.download = "factosdejesus-qr.png";
        document.body.appendChild(link);
        link.click();
        link.remove();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div
      className={
        compact
          ? "space-y-5"
          : "rounded-2xl bg-ivory border border-limestone p-6 sm:p-7 space-y-6"
      }
    >
      {/* Direct install without QR (shown in full Profile panel) */}
      {mode === "both" && (
        <div className="pb-6 border-b border-hairline">
          <DirectInstallGuide />
        </div>
      )}

      {/* Optional QR Code install path */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
        <div className="flex flex-col items-center gap-2.5 self-center sm:self-start shrink-0">
          <div
            ref={qrWrapperRef}
            className="p-3.5 rounded-2xl bg-white border border-gold-line shadow-xs"
          >
            <QRCodeSVG
              value={normalizedUrl}
              size={compact ? 168 : 150}
              bgColor="#FFFFFF"
              fgColor="#1F1A14"
              level="M"
            />
          </div>
          <button
            type="button"
            onClick={handleDownloadQR}
            className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium text-gold-deep hover:bg-gold-soft flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Descargar QR</span>
          </button>
        </div>

        <div className="flex-1 min-w-0 space-y-3.5 w-full">
          <div>
            <p className="text-xs tracking-widest uppercase text-stone font-medium">
              Opción con código QR
            </p>
            <h3 className="font-serif text-xl sm:text-2xl font-semibold text-ink mt-1">
              Escanea desde otro celular
            </h3>
            <p className="text-xs sm:text-sm text-umber mt-1 leading-relaxed">
              Si estás viendo la app en el computador, escanea este QR con la
              cámara del teléfono para abrirla e instalarla al instante.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="url"
              value={appUrl}
              onChange={(e) => setAppUrl(e.target.value)}
              aria-label="Enlace para el código QR"
              className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 rounded-xl bg-alabaster border border-limestone focus:border-gold focus:outline-none text-xs text-ink"
            />
            <button
              type="button"
              onClick={handleCopyUrl}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-limestone bg-alabaster hover:border-gold-line text-xs font-semibold text-ink flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-gold-deep" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-gold-deep" />
                  <span>Copiar enlace</span>
                </>
              )}
            </button>
          </div>

          {!isInstalled && isInstallable && mode === "qr" && (
            <button
              type="button"
              onClick={() => void install()}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-gold text-accent-ink hover:opacity-90 text-sm font-semibold flex items-center justify-center gap-2 transition-opacity"
            >
              <Smartphone className="w-4 h-4" />
              <span>Instalar aquí sin QR</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface AppInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AppInstallModal({ isOpen, onClose }: AppInstallModalProps) {
  const [tab, setTab] = useState<"direct" | "qr">("direct");

  useEffect(() => {
    if (isOpen) {
      setTab("direct");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Descargar e instalar FactosdeJesús"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-xl rounded-2xl bg-ivory border border-limestone p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 pb-4 mb-4 border-b border-hairline">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-gold-soft border border-gold-line text-gold-deep flex items-center justify-center shrink-0">
              <Download className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-serif text-2xl font-semibold text-ink leading-tight">
                Descargar FactosdeJesús
              </h2>
              <p className="text-xs text-stone">
                Instálala directo sin QR o escanea el código QR
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="min-h-[38px] min-w-[38px] -mr-1 flex items-center justify-center rounded-xl text-umber hover:bg-parchment"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Clean switch between Direct Install (no QR) and QR Code */}
        <div
          role="tablist"
          aria-label="Elegir método de instalación"
          className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-parchment border border-limestone mb-5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "direct"}
            onClick={() => setTab("direct")}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              tab === "direct"
                ? "bg-ivory text-ink shadow-xs"
                : "text-umber hover:text-ink"
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Sin QR (directo)</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={tab === "qr"}
            onClick={() => setTab("qr")}
            className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
              tab === "qr"
                ? "bg-ivory text-ink shadow-xs"
                : "text-umber hover:text-ink"
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Con código QR</span>
          </button>
        </div>

        {tab === "direct" ? (
          <DirectInstallGuide compact />
        ) : (
          <AppQRPanel compact mode="qr" />
        )}
      </div>
    </div>
  );
}

interface PWAInstallButtonProps {
  onOpenQRModal: () => void;
}

export function PWAInstallButton({ onOpenQRModal }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const handleClick = () => {
    if (isInstallable && !isInstalled) {
      void install();
      return;
    }
    onOpenQRModal();
  };

  const canOneTap = isInstallable && !isInstalled;

  return (
    <button
      type="button"
      onClick={handleClick}
      className={`min-h-[40px] px-2.5 sm:px-3 py-2 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
        canOneTap
          ? "bg-gold text-accent-ink hover:opacity-90 border border-gold-deep"
          : "border border-gold-line bg-gold-soft/75 hover:bg-gold-soft text-gold-deep"
      }`}
      aria-label={
        canOneTap
          ? "Descargar e instalar aplicación en tu dispositivo"
          : "Descargar aplicación o ver código QR"
      }
      title="Instalar app con o sin QR"
    >
      <Download className="w-4 h-4 shrink-0" strokeWidth={2} />
      <span className="hidden sm:inline">
        {canOneTap ? "Instalar" : "Descargar app"}
      </span>
    </button>
  );
}

interface MobileInstallBannerProps {
  onOpenQRModal: () => void;
}

const INSTALL_BANNER_DISMISSED_KEY = "factos_install_banner_dismissed_v1";

export function MobileInstallBanner({
  onOpenQRModal,
}: MobileInstallBannerProps) {
  const { isInstallable, isInstalled, isIOS, isMobile, install } =
    usePWAInstall();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(INSTALL_BANNER_DISMISSED_KEY) === "1";
    } catch {
      return false;
    }
  });

  if (isInstalled || dismissed || (!isInstallable && !isMobile)) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(INSTALL_BANNER_DISMISSED_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  };

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    onOpenQRModal();
  };

  return (
    <div
      role="region"
      aria-label="Instalar aplicación FactosdeJesús"
      className="md:hidden fixed bottom-[74px] inset-x-3 z-40 rounded-2xl bg-ivory/98 backdrop-blur-md border border-gold-line shadow-xl px-3.5 py-3 flex items-center gap-3"
    >
      <img
        src="/pwa-192x192.png"
        alt="Icono de FactosdeJesús"
        className="w-10 h-10 rounded-xl border border-limestone shrink-0"
      />
      <div className="min-w-0 flex-1">
        <p className="text-xs font-semibold text-ink truncate">
          FactosdeJesús
        </p>
        <p className="text-[11px] text-stone truncate">
          {isInstallable
            ? "Descárgala directo sin QR"
            : isIOS
            ? "Instálala en iPhone sin QR"
            : "Instálala en tu celular sin QR"}
        </p>
      </div>
      <button
        type="button"
        onClick={() => void handleInstallClick()}
        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gold text-accent-ink text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" strokeWidth={2} />
        <span>{isInstallable ? "Instalar" : "Descargar"}</span>
      </button>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Ocultar aviso de instalación"
        className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-lg text-stone hover:text-ink shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
