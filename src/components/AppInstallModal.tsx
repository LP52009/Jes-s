import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Download,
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
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#1F1A14] text-[#FAF7F2] border border-[#DFC99B]/40 px-3.5 py-2 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#DFC99B] shrink-0" />
      <span>Modo sin conexión — usando lecturas guardadas</span>
    </div>
  );
}

interface AppQRPanelProps {
  compact?: boolean;
}

export function AppQRPanel({ compact = false }: AppQRPanelProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [appUrl, setAppUrl] = useState("https://jes-s.onrender.com");
  const [copied, setCopied] = useState(false);
  const qrWrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setAppUrl(window.location.origin);
    }
  }, []);

  const normalizedUrl = appUrl.trim() || "https://jes-s.onrender.com";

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
        ctx.fillStyle = "#FAF7F2";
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
          : "rounded-2xl bg-[#FDFBF7] border border-[#E5DDD0] p-6 sm:p-7"
      }
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center gap-6">
        {/* Scannable QR Code */}
        <div className="flex flex-col items-center gap-2.5 self-center sm:self-start shrink-0">
          <div
            ref={qrWrapperRef}
            className="p-3.5 rounded-2xl bg-white border border-[#DFC99B] shadow-xs"
          >
            <QRCodeSVG
              value={normalizedUrl}
              size={compact ? 168 : 156}
              bgColor="#FFFFFF"
              fgColor="#1F1A14"
              level="M"
            />
          </div>
          <button
            type="button"
            onClick={handleDownloadQR}
            className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium text-[#805C1B] hover:bg-[#F5ECD8] flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Descargar QR</span>
          </button>
        </div>

        {/* Details, URL, and Install Controls */}
        <div className="flex-1 min-w-0 space-y-4 w-full">
          <div>
            <p className="text-xs tracking-widest uppercase text-[#847868] font-medium">
              App instalable (PWA)
            </p>
            <h3 className="font-serif text-2xl font-semibold text-[#1F1A14] mt-1">
              Lleva FactosdeJesús en tu celular
            </h3>
            <p className="text-xs sm:text-sm text-[#5C5246] mt-1 leading-relaxed">
              Escanea este código QR con la cámara de tu teléfono para abrir la
              app e instalarla en tu pantalla de inicio sin usar tiendas de
              aplicaciones.
            </p>
          </div>

          {/* URL field + copy */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="url"
              value={appUrl}
              onChange={(e) => setAppUrl(e.target.value)}
              aria-label="Enlace para el código QR"
              className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FAF7F2] border border-[#E5DDD0] focus:border-[#A67C2E] focus:outline-none text-xs text-[#1F1A14]"
            />
            <button
              type="button"
              onClick={handleCopyUrl}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] hover:border-[#DFC99B] text-xs font-semibold text-[#1F1A14] flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#805C1B]" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#805C1B]" />
                  <span>Copiar enlace</span>
                </>
              )}
            </button>
          </div>

          {/* Native install CTA or platform guide */}
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => void install()}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-[#A67C2E] text-white hover:bg-[#805C1B] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Smartphone className="w-4 h-4" />
              <span>Instalar aplicación en este dispositivo</span>
            </button>
          )}

          {isInstalled && (
            <p className="text-xs font-medium text-[#805C1B] flex items-center gap-1.5">
              <Check className="w-4 h-4 shrink-0" />
              <span>Ya estás usando FactosdeJesús como aplicación instalada.</span>
            </p>
          )}

          {!isInstalled && !isInstallable && (
            <div className="rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] p-3.5 text-xs text-[#5C5246] space-y-1.5">
              {isIOS ? (
                <p className="leading-relaxed">
                  <strong className="text-[#1F1A14]">En iPhone / iPad (Safari):</strong>{" "}
                  toca el botón{" "}
                  <span className="inline-flex items-center gap-1 font-semibold text-[#1F1A14]">
                    Compartir <Share className="w-3 h-3" />
                  </span>{" "}
                  y selecciona <strong>Agregar a inicio</strong>.
                </p>
              ) : (
                <>
                  <p className="leading-relaxed">
                    <strong className="text-[#1F1A14]">Android (Chrome):</strong>{" "}
                    escanea el QR, abre el menú <strong>⋮</strong> y toca{" "}
                    <strong>Instalar aplicación</strong>.
                  </p>
                  <p className="leading-relaxed">
                    <strong className="text-[#1F1A14]">iPhone (Safari):</strong>{" "}
                    escanea el QR, toca <strong>Compartir</strong> y luego{" "}
                    <strong>Agregar a inicio</strong>.
                  </p>
                </>
              )}
            </div>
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
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Instalar FactosdeJesús como aplicación"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1F1A14]/45 backdrop-blur-[2px]"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#FDFBF7] border border-[#E5DDD0] p-6 shadow-xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 pb-4 mb-5 border-b border-[#EAE2D6]">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-[#F5ECD8] border border-[#DFC99B] text-[#805C1B] flex items-center justify-center shrink-0">
              <QrCode className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#1F1A14] leading-tight">
                Instalar App y Código QR
              </h2>
              <p className="text-xs text-[#847868]">
                Acceso directo en Android, iPhone y escritorio
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="min-h-[38px] min-w-[38px] -mr-1 flex items-center justify-center rounded-xl text-[#5C5246] hover:bg-[#F3EDE2]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <AppQRPanel compact />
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

  return (
    <button
      type="button"
      onClick={handleClick}
      className="min-h-[40px] px-3 py-2 rounded-xl border border-[#DFC99B] bg-[#F5ECD8]/70 hover:bg-[#F5ECD8] text-xs sm:text-sm font-medium text-[#805C1B] flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
      aria-label="Instalar aplicación o ver código QR"
    >
      <QrCode className="w-4 h-4 shrink-0" strokeWidth={1.75} />
      <span className="hidden sm:inline">
        {isInstallable && !isInstalled ? "Instalar App" : "App / QR"}
      </span>
    </button>
  );
}
