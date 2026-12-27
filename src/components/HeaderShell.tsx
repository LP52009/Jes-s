import { Menu, Moon, Share2, Sun } from "lucide-react";
import type { AppScreen } from "../types";
import { PWAInstallButton } from "./AppInstallModal";

interface HeaderShellProps {
  activeScreen: AppScreen;
  onSelectScreen: (screen: AppScreen) => void;
  onOpenDrawer: () => void;
  onNewChat: () => void;
  onOpenQRModal: () => void;
  onOpenShareModal: () => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

const NAV_ITEMS: Array<{ id: AppScreen; label: string }> = [
  { id: "chat", label: "Chat" },
  { id: "bible", label: "Biblia" },
  { id: "devotional", label: "Devocional" },
  { id: "images", label: "Imágenes" },
  { id: "profile", label: "Perfil" },
];

export function HeaderShell({
  activeScreen,
  onSelectScreen,
  onOpenDrawer,
  onNewChat,
  onOpenQRModal,
  onOpenShareModal,
  theme,
  onToggleTheme,
}: HeaderShellProps) {
  const isDark = theme === "dark";

  return (
    <header className="sticky top-0 z-30 h-16 bg-alabaster/95 backdrop-blur-md border-b border-limestone">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3 sm:gap-8">
        {/* Zone 1: Drawer trigger + single-line Brand wordmark */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label="Abrir menú de navegación"
            className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-ink hover:bg-parchment transition-colors duration-150"
          >
            <Menu className="w-5 h-5" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => onSelectScreen("devotional")}
            className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-ink whitespace-nowrap shrink-0 hover:text-gold-deep transition-colors duration-150"
          >
            FactosdeJesús
          </button>
        </div>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-5 lg:gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectScreen(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isActive ? "text-ink" : "text-umber hover:text-ink"
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[1px] h-[2px] bg-gold rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme toggle + App/QR trigger + primary contextual action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            title={isDark ? "Modo claro" : "Modo oscuro"}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-limestone bg-ivory hover:bg-parchment text-ink transition-colors duration-150 shrink-0"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-gold-deep" strokeWidth={1.85} />
            ) : (
              <Moon className="w-4 h-4 text-umber" strokeWidth={1.85} />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenShareModal}
            aria-label="Compartir aplicación por WhatsApp o Instagram"
            title="Compartir app"
            className="hidden sm:flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-limestone bg-ivory hover:bg-parchment text-ink transition-colors duration-150 shrink-0"
          >
            <Share2 className="w-4 h-4 text-gold-deep" strokeWidth={1.85} />
          </button>

          <PWAInstallButton onOpenQRModal={onOpenQRModal} />

          {activeScreen === "chat" ? (
            <button
              type="button"
              onClick={onNewChat}
              className="min-h-[40px] px-2.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-ink text-cta-ink hover:opacity-90 transition-opacity duration-150 whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">Nuevo</span>
              <span className="hidden sm:inline">Nueva consulta</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectScreen("chat")}
              className="min-h-[40px] px-2.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-gold text-accent-ink hover:opacity-90 transition-opacity duration-150 whitespace-nowrap shrink-0"
            >
              <span className="sm:hidden">Chat</span>
              <span className="hidden sm:inline">Abrir Chat</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
