import { useEffect, useState } from "react";
import {
  BookMarked,
  BookOpen,
  ChevronRight,
  ImagePlus,
  MessageSquareText,
  Moon,
  QrCode,
  Share2,
  Sun,
  User,
  X,
} from "lucide-react";
import type { AppScreen, BibleTranslation, UserProfile } from "../types";

interface NavigationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeScreen: AppScreen;
  onSelectScreen: (screen: AppScreen) => void;
  translation: BibleTranslation;
  profile: UserProfile;
  onOpenQRModal: () => void;
  onOpenShareModal: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

const DRAWER_LINKS: Array<{
  id: AppScreen;
  title: string;
  subtitle: string;
  icon: typeof MessageSquareText;
}> = [
  {
    id: "chat",
    title: "FactosdeJesús Chat",
    subtitle: "Consultas históricas y bíblicas",
    icon: MessageSquareText,
  },
  {
    id: "bible",
    title: "Biblia y Versiones",
    subtitle: "18 en español y 160+ traducciones",
    icon: BookMarked,
  },
  {
    id: "devotional",
    title: "Devocional y Reflexiones",
    subtitle: "Lectura diaria y diario personal",
    icon: BookOpen,
  },
  {
    id: "images",
    title: "Generador de imágenes",
    subtitle: "Realistas y varios estilos",
    icon: ImagePlus,
  },
  {
    id: "profile",
    title: "Perfil y Ajustes",
    subtitle: "Traducción, avisos y cuenta",
    icon: User,
  },
];

function getInitials(name: string): string {
  if (!name.trim() || name === "Crear nombre de usuario") return "FJ";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "FJ";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function NavigationDrawer({
  isOpen,
  onClose,
  activeScreen,
  onSelectScreen,
  translation,
  profile,
  onOpenQRModal,
  onOpenShareModal,
  theme,
  onToggleTheme,
}: NavigationDrawerProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const isDark = theme === "dark";

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  const handleNavigate = (screen: AppScreen) => {
    onSelectScreen(screen);
    onClose();
  };

  return (
    <div
      aria-hidden={!isOpen}
      className={`fixed inset-0 z-50 transition-opacity duration-200 ${
        isOpen
          ? "opacity-100 pointer-events-auto"
          : "opacity-0 pointer-events-none"
      }`}
    >
      {/* Backdrop scrim */}
      <div
        onClick={onClose}
        className="absolute inset-0 bg-black/45 backdrop-blur-[2px]"
      />

      {/* Slide-out panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Menú de navegación de FactosdeJesús"
        className={`relative h-full w-[86vw] max-w-[340px] bg-alabaster border-r border-limestone shadow-xl flex flex-col justify-between transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Top drawer header + links */}
        <div className="p-5 sm:p-6 overflow-y-auto">
          <div className="flex items-center justify-between pb-5 border-b border-limestone">
            <div>
              <p className="font-serif text-2xl font-semibold text-ink leading-none">
                FactosdeJesús
              </p>
              <p className="text-xs text-stone mt-1.5">
                Estudio histórico y devocional
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar menú"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-umber hover:bg-parchment hover:text-ink transition-colors"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>

          <nav aria-label="Secciones de la aplicación" className="mt-6 space-y-2">
            {DRAWER_LINKS.map((item) => {
              const Icon = item.icon;
              const isActive = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full min-h-[56px] px-3.5 py-3 rounded-xl flex items-center gap-3.5 text-left transition-colors duration-150 border ${
                    isActive
                      ? "bg-gold-soft/80 border-gold-line text-ink"
                      : "bg-transparent border-transparent text-umber hover:bg-parchment hover:text-ink"
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      isActive
                        ? "bg-gold text-accent-ink"
                        : "bg-parchment text-umber"
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-ink truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-stone truncate mt-0.5">
                      {item.subtitle}
                    </p>
                  </div>
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? "text-gold-deep" : "text-stone"
                    }`}
                    strokeWidth={1.75}
                  />
                </button>
              );
            })}
          </nav>

          {/* Theme, translation summary & App QR trigger */}
          <div className="mt-8 pt-6 border-t border-limestone space-y-2.5">
            <button
              type="button"
              onClick={onToggleTheme}
              className="w-full px-3.5 py-3 rounded-xl bg-ivory border border-limestone hover:border-gold-line flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {isDark ? (
                  <Sun className="w-4 h-4 text-gold-deep shrink-0" />
                ) : (
                  <Moon className="w-4 h-4 text-gold-deep shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs text-stone">Apariencia</p>
                  <p className="text-sm font-semibold text-ink mt-0.5">
                    {isDark ? "Modo oscuro" : "Modo claro"}
                  </p>
                </div>
              </div>
              <span className="text-xs font-medium text-gold-deep whitespace-nowrap shrink-0">
                {isDark ? "Pasar a claro" : "Pasar a oscuro"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate("profile")}
              className="w-full px-3.5 py-3 rounded-xl bg-ivory border border-limestone hover:border-gold-line flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div>
                <p className="text-xs text-stone">Traducción activa</p>
                <p className="text-sm font-semibold text-ink mt-0.5">
                  {translation}
                </p>
              </div>
              <span className="text-xs font-medium text-gold-deep whitespace-nowrap shrink-0">
                Cambiar
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenShareModal();
              }}
              className="w-full px-3.5 py-3 rounded-xl bg-ivory border border-limestone hover:border-gold-line flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Share2 className="w-4 h-4 text-gold-deep shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink truncate">
                    Compartir App
                  </p>
                  <p className="text-xs text-umber truncate">
                    Enviar por WhatsApp o Instagram
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-gold-deep shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenQRModal();
              }}
              className="w-full px-3.5 py-3 rounded-xl bg-gold-soft/75 border border-gold-line hover:bg-gold-soft flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <QrCode className="w-4 h-4 text-gold-deep shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink truncate">
                    Descargar App
                  </p>
                  <p className="text-xs text-umber truncate">
                    Directo sin QR o con código QR
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-gold-deep shrink-0" />
            </button>
          </div>
        </div>

        {/* Bottom user summary */}
        <div className="p-4 sm:p-5 border-t border-limestone bg-parchment/60">
          <button
            type="button"
            onClick={() => handleNavigate("profile")}
            className="w-full min-h-[48px] flex items-center gap-3 text-left rounded-xl p-1.5 hover:bg-alabaster/80 transition-colors"
          >
            {profile.avatarUrl && !avatarFailed ? (
              <img
                src={profile.avatarUrl}
                alt={profile.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-10 h-10 rounded-full object-cover border border-gold-line shrink-0"
              />
            ) : (
              <span className="w-10 h-10 rounded-full bg-gold-soft border border-gold-line text-gold-deep font-serif font-semibold text-base flex items-center justify-center shrink-0">
                {getInitials(profile.name)}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink truncate">
                {profile.name}
              </p>
              <p className="text-xs text-stone truncate">{profile.email}</p>
            </div>
            <ChevronRight
              className="w-4 h-4 text-stone shrink-0"
              strokeWidth={1.75}
            />
          </button>
        </div>
      </aside>
    </div>
  );
}
