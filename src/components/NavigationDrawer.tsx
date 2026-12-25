import { useEffect, useState } from "react";
import {
  BookOpen,
  ChevronRight,
  MessageSquareText,
  QrCode,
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
    id: "devotional",
    title: "Devocional y Reflexiones",
    subtitle: "Lectura diaria y diario personal",
    icon: BookOpen,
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
}: NavigationDrawerProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);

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
        className="absolute inset-0 bg-[#1F1A14]/35 backdrop-blur-[2px]"
      />

      {/* Slide-out panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Menú de navegación de FactosdeJesús"
        className={`relative h-full w-[86vw] max-w-[340px] bg-[#FAF7F2] border-r border-[#E5DDD0] shadow-xl flex flex-col justify-between transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Top drawer header + links */}
        <div className="p-5 sm:p-6 overflow-y-auto">
          <div className="flex items-center justify-between pb-5 border-b border-[#E5DDD0]">
            <div>
              <p className="font-serif text-2xl font-semibold text-[#1F1A14] leading-none">
                FactosdeJesús
              </p>
              <p className="text-xs text-[#847868] mt-1.5">
                Estudio histórico y devocional
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar menú"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#5C5246] hover:bg-[#F3EDE2] hover:text-[#1F1A14] transition-colors"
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
                      ? "bg-[#F5ECD8]/80 border-[#DFC99B] text-[#1F1A14]"
                      : "bg-transparent border-transparent text-[#5C5246] hover:bg-[#F3EDE2] hover:text-[#1F1A14]"
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      isActive
                        ? "bg-[#A67C2E] text-white"
                        : "bg-[#F3EDE2] text-[#5C5246]"
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.75} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#1F1A14] truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-[#847868] truncate mt-0.5">
                      {item.subtitle}
                    </p>
                  </div>
                  <ChevronRight
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? "text-[#805C1B]" : "text-[#A39685]"
                    }`}
                    strokeWidth={1.75}
                  />
                </button>
              );
            })}
          </nav>

          {/* Active Bible translation quick summary & App QR trigger */}
          <div className="mt-8 pt-6 border-t border-[#E5DDD0] space-y-2.5">
            <button
              type="button"
              onClick={() => handleNavigate("profile")}
              className="w-full px-3.5 py-3 rounded-xl bg-[#FDFBF7] border border-[#E5DDD0] hover:border-[#DFC99B] flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div>
                <p className="text-xs text-[#847868]">Traducción activa</p>
                <p className="text-sm font-semibold text-[#1F1A14] mt-0.5">
                  {translation}
                </p>
              </div>
              <span className="text-xs font-medium text-[#805C1B] whitespace-nowrap shrink-0">
                Cambiar
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenQRModal();
              }}
              className="w-full px-3.5 py-3 rounded-xl bg-[#F5ECD8]/65 border border-[#DFC99B] hover:bg-[#F5ECD8] flex items-center justify-between gap-3 text-left transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <QrCode className="w-4 h-4 text-[#805C1B] shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1F1A14] truncate">
                    Instalar App / QR
                  </p>
                  <p className="text-xs text-[#5C5246] truncate">
                    Abrir en tu celular como app
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#805C1B] shrink-0" />
            </button>
          </div>
        </div>

        {/* Bottom user summary */}
        <div className="p-4 sm:p-5 border-t border-[#E5DDD0] bg-[#F3EDE2]/60">
          <button
            type="button"
            onClick={() => handleNavigate("profile")}
            className="w-full min-h-[48px] flex items-center gap-3 text-left rounded-xl p-1.5 hover:bg-[#FAF7F2]/80 transition-colors"
          >
            {profile.avatarUrl && !avatarFailed ? (
              <img
                src={profile.avatarUrl}
                alt={profile.name}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-10 h-10 rounded-full object-cover border border-[#DFC99B] shrink-0"
              />
            ) : (
              <span className="w-10 h-10 rounded-full bg-[#F5ECD8] border border-[#DFC99B] text-[#805C1B] font-serif font-semibold text-base flex items-center justify-center shrink-0">
                {getInitials(profile.name)}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-[#1F1A14] truncate">
                {profile.name}
              </p>
              <p className="text-xs text-[#847868] truncate">{profile.email}</p>
            </div>
            <ChevronRight
              className="w-4 h-4 text-[#847868] shrink-0"
              strokeWidth={1.75}
            />
          </button>
        </div>
      </aside>
    </div>
  );
}
