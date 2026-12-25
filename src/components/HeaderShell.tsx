import { Menu } from "lucide-react";
import type { AppScreen } from "../types";
import { PWAInstallButton } from "./AppInstallModal";

interface HeaderShellProps {
  activeScreen: AppScreen;
  onSelectScreen: (screen: AppScreen) => void;
  onOpenDrawer: () => void;
  onNewChat: () => void;
  onOpenQRModal: () => void;
}

const NAV_ITEMS: Array<{ id: AppScreen; label: string }> = [
  { id: "chat", label: "FactosdeJesús Chat" },
  { id: "devotional", label: "Devocional y Reflexiones" },
  { id: "profile", label: "Perfil y Ajustes" },
];

export function HeaderShell({
  activeScreen,
  onSelectScreen,
  onOpenDrawer,
  onNewChat,
  onOpenQRModal,
}: HeaderShellProps) {
  return (
    <header className="sticky top-0 z-30 h-16 bg-[#FAF7F2]/95 backdrop-blur-md border-b border-[#E5DDD0]">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Drawer trigger + single-line Brand wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenDrawer}
            aria-label="Abrir menú de navegación"
            className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-xl text-[#1F1A14] hover:bg-[#F3EDE2] transition-colors duration-150"
          >
            <Menu className="w-5 h-5" strokeWidth={1.75} />
          </button>

          <button
            type="button"
            onClick={() => onSelectScreen("devotional")}
            className="font-serif text-2xl font-semibold tracking-tight text-[#1F1A14] whitespace-nowrap shrink-0 hover:text-[#805C1B] transition-colors duration-150"
          >
            FactosdeJesús
          </button>
        </div>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav
          aria-label="Navegación principal"
          className="hidden md:flex items-center gap-7"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectScreen(item.id)}
                className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 ${
                  isActive
                    ? "text-[#1F1A14]"
                    : "text-[#5C5246] hover:text-[#1F1A14]"
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[1px] h-[2px] bg-[#A67C2E] rounded-full"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: App / QR trigger + primary contextual action */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton onOpenQRModal={onOpenQRModal} />

          {activeScreen === "chat" ? (
            <button
              type="button"
              onClick={onNewChat}
              className="min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-[#1F1A14] text-[#FAF7F2] hover:bg-[#332B22] transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              Nueva consulta
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onSelectScreen("chat")}
              className="min-h-[40px] px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-[#A67C2E] text-white hover:bg-[#805C1B] transition-colors duration-150 whitespace-nowrap shrink-0"
            >
              Abrir Chat
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
