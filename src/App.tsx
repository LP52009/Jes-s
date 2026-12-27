import { useEffect, useState } from "react";
import {
  BookMarked,
  BookOpen,
  ImagePlus,
  MessageSquareText,
  User,
} from "lucide-react";
import {
  AppInstallModal,
  MobileInstallBanner,
  OfflineIndicator,
  type InstallModalTab,
} from "./components/AppInstallModal";
import { BibleView } from "./components/BibleView";
import { ChatView } from "./components/ChatView";
import { DevotionalView } from "./components/DevotionalView";
import { HeaderShell } from "./components/HeaderShell";
import { ImageStudioView } from "./components/ImageStudioView";
import { NavigationDrawer } from "./components/NavigationDrawer";
import { ProfileSettingsView } from "./components/ProfileSettingsView";
import { VoiceModeModal } from "./components/VoiceModeModal";
import type {
  AppScreen,
  ChatMessage,
  ReadingSettings,
  SavedReflection,
  UserProfile,
} from "./types";

const STORAGE_KEYS = {
  profile: "factos_profile_v1",
  settings: "factos_settings_v1",
  reflections: "factos_reflections_v1",
  completed: "factos_completed_v1",
  chat: "factos_chat_v1",
};

const DEFAULT_PROFILE: UserProfile = {
  name: "Crear nombre de usuario",
  email: "equipo01@csanignacio.cl",
  bio: "Lectura diaria de los Evangelios e historia del siglo I",
  avatarUrl: "/src/assets/images/user_avatar_portrait_1797361169210.jpg",
  isSignedIn: true,
};

const DEFAULT_SETTINGS: ReadingSettings = {
  translation: "RVR1960",
  dailyReminder: true,
  reminderTime: "07:30",
  showHistoricalNotes: true,
  largeReadingFont: false,
  includeScriptureRefs: true,
  voiceName: "device",
  autoReadReplies: false,
  theme: "light",
};

const VOICE_MIGRATION_KEY = "factos_voice_unlimited_v1";

function getInitialTheme(): "light" | "dark" {
  try {
    if (
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    ) {
      return "dark";
    }
  } catch {
    // Ignore
  }
  return "light";
}

const DEFAULT_REFLECTIONS: SavedReflection[] = [
  {
    id: "ref-seed-1",
    title: "Quietud en medio de la tormenta",
    content:
      "La escena de la barca en Galilea recuerda que el descanso interior no depende de que desaparezca el viento, sino de saber quién va en la popa.",
    reference: "Marcos 4:37-40",
    source: "personal",
    translation: "RVR1960",
    createdAt: "15 dic",
  },
  {
    id: "ref-seed-2",
    title: "Casas de basalto en Cafarnaún",
    content:
      "Los techos planos de ramas y barro sobre muros de piedra volcánica ayudan a entender cómo bajaron al paralítico frente a la multitud.",
    reference: "Marcos 2:4",
    source: "chat",
    translation: "RVR1960",
    createdAt: "14 dic",
  },
];

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function formatShortTime(): string {
  return new Date().toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatShortDate(): string {
  return new Date().toLocaleDateString("es-ES", {
    day: "numeric",
    month: "short",
  });
}

export default function App() {
  const [activeScreen, setActiveScreen] = useState<AppScreen>("profile");
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isQRModalOpen, setIsQRModalOpen] = useState(false);
  const [installModalTab, setInstallModalTab] =
    useState<InstallModalTab>("direct");
  const [isVoiceModeOpen, setIsVoiceModeOpen] = useState(false);

  const openInstallModal = (tab: InstallModalTab = "direct") => {
    setInstallModalTab(tab);
    setIsQRModalOpen(true);
  };

  // Auto-open install modal when arriving from a shared WhatsApp / Instagram link (?instalar=1)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get("instalar") === "1") {
        setInstallModalTab("direct");
        setIsQRModalOpen(true);
        params.delete("instalar");
        const nextSearch = params.toString();
        const nextUrl = `${window.location.pathname}${
          nextSearch ? `?${nextSearch}` : ""
        }${window.location.hash}`;
        window.history.replaceState({}, "", nextUrl);
      }
    } catch {
      // Ignore URL parse errors
    }
  }, []);
  const [imageSeedPrompt, setImageSeedPrompt] = useState<string | undefined>(
    undefined
  );

  const [profile, setProfile] = useState<UserProfile>(() => {
    const loaded = loadJson(STORAGE_KEYS.profile, DEFAULT_PROFILE);
    if (!loaded.name || loaded.name === "Sofía Mendoza") {
      return { ...loaded, name: "Crear nombre de usuario" };
    }
    return loaded;
  });
  const [settings, setSettings] = useState<ReadingSettings>(() => {
    const saved = loadJson<Partial<ReadingSettings>>(STORAGE_KEYS.settings, {});
    const merged: ReadingSettings = {
      ...DEFAULT_SETTINGS,
      theme: getInitialTheme(),
      ...saved,
    };
    try {
      if (!window.localStorage.getItem(VOICE_MIGRATION_KEY)) {
        window.localStorage.setItem(VOICE_MIGRATION_KEY, "1");
        merged.voiceName = "device";
      }
    } catch {
      merged.voiceName = "device";
    }
    return merged;
  });
  const [reflections, setReflections] = useState<SavedReflection[]>(() =>
    loadJson(STORAGE_KEYS.reflections, DEFAULT_REFLECTIONS)
  );
  const [completedIds, setCompletedIds] = useState<string[]>(() =>
    loadJson(STORAGE_KEYS.completed, ["monte-bienaventuranzas"])
  );
  const [messages, setMessages] = useState<ChatMessage[]>(() =>
    loadJson(STORAGE_KEYS.chat, [])
  );

  const [savedMessageIds, setSavedMessageIds] = useState<string[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  const activeTheme = settings.theme === "dark" ? "dark" : "light";

  const handleToggleTheme = () => {
    setSettings((prev) => ({
      ...prev,
      theme: prev.theme === "dark" ? "light" : "dark",
    }));
  };

  useEffect(() => {
    const root = document.documentElement;
    if (activeTheme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute("content", activeTheme === "dark" ? "#14110E" : "#FAF7F2");
    }
  }, [activeTheme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    } catch {
      // Ignore storage quota errors
    }
  }, [profile]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.settings,
        JSON.stringify(settings)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.reflections,
        JSON.stringify(reflections)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [reflections]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.completed,
        JSON.stringify(completedIds)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [completedIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.chat, JSON.stringify(messages));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages]);

  const sendConversationToServer = async (
    nextMessages: ChatMessage[]
  ): Promise<string | null> => {
    setIsSending(true);
    setChatError(null);

    const assistantId = `msg-${Date.now()}-assistant`;

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify({
          messages: nextMessages.map((m) => ({
            role: m.role,
            content: m.content,
          })),
          translation: settings.translation,
          includeHistoricalContext: settings.showHistoricalNotes,
          includeReferences: settings.includeScriptureRefs,
          stream: true,
        }),
      });

      const contentType = response.headers.get("content-type") ?? "";

      if (!response.ok || !contentType.includes("text/event-stream") || !response.body) {
        const payload = (await response.json()) as {
          reply?: string;
          error?: string;
        };

        if (!response.ok || !payload.reply) {
          throw new Error(
            payload.error ||
              "No fue posible obtener respuesta del servidor en este momento."
          );
        }

        const assistantMsg: ChatMessage = {
          id: assistantId,
          role: "assistant",
          content: payload.reply,
          translation: settings.translation,
          createdAt: formatShortTime(),
        };

        setMessages((prev) => [...prev, assistantMsg]);
        return payload.reply;
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let accumulated = "";
      let created = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split("\n\n");
        buffer = events.pop() ?? "";

        for (const rawEvent of events) {
          const dataLine = rawEvent
            .split("\n")
            .find((line) => line.startsWith("data: "));
          if (!dataLine) continue;

          const parsed = JSON.parse(dataLine.slice(6)) as {
            delta?: string;
            done?: boolean;
            error?: string;
          };

          if (parsed.error) {
            throw new Error(parsed.error);
          }

          if (parsed.delta) {
            accumulated += parsed.delta;
            if (!created) {
              created = true;
              const initialMsg: ChatMessage = {
                id: assistantId,
                role: "assistant",
                content: accumulated,
                translation: settings.translation,
                createdAt: formatShortTime(),
              };
              setMessages((prev) => [...prev, initialMsg]);
            } else {
              const nextContent = accumulated;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: nextContent } : m
                )
              );
            }
          }
        }
      }

      if (!created) {
        throw new Error(
          "No se pudo generar una respuesta en este momento. Inténtalo de nuevo."
        );
      }

      return accumulated;
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Ocurrió un error al conectar con FactosdeJesús Chat.";
      setChatError(msg);
      return null;
    } finally {
      setIsSending(false);
    }
  };

  const handleSendMessage = (content: string) => {
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-user`,
      role: "user",
      content,
      translation: settings.translation,
      createdAt: formatShortTime(),
    };
    const updated = [...messages, userMsg];
    setMessages(updated);
    void sendConversationToServer(updated);
  };

  const handleSendVoiceMessage = async (
    content: string
  ): Promise<string | null> => {
    const userMsg: ChatMessage = {
      id: `msg-${Date.now()}-user`,
      role: "user",
      content,
      translation: settings.translation,
      createdAt: formatShortTime(),
    };
    const updated = [...messages, userMsg];
    setMessages(updated);
    return sendConversationToServer(updated);
  };

  const handleRetryLast = () => {
    if (messages.length === 0 || isSending) return;
    void sendConversationToServer(messages);
  };

  const handleNewChat = () => {
    setMessages([]);
    setChatError(null);
  };

  const handleSaveChatToReflections = (message: ChatMessage) => {
    if (savedMessageIds.includes(message.id)) return;
    const firstSentence =
      message.content.split(/[.!?\n]/)[0]?.trim().slice(0, 60) ||
      "Apunte de FactosdeJesús Chat";
    const newItem: SavedReflection = {
      id: `ref-${Date.now()}`,
      title: firstSentence,
      content: message.content,
      reference: "Consulta en Chat",
      source: "chat",
      translation: message.translation,
      createdAt: formatShortDate(),
    };
    setReflections((prev) => [newItem, ...prev]);
    setSavedMessageIds((prev) => [...prev, message.id]);
  };

  const handleAddReflection = (
    title: string,
    content: string,
    reference: string
  ) => {
    const item: SavedReflection = {
      id: `ref-${Date.now()}`,
      title,
      content,
      reference,
      source: "personal",
      translation: settings.translation,
      createdAt: formatShortDate(),
    };
    setReflections((prev) => [item, ...prev]);
  };

  const handleUpdateReflection = (
    id: string,
    title: string,
    content: string
  ) => {
    setReflections((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, title, content } : item
      )
    );
  };

  const handleDeleteReflection = (id: string) => {
    setReflections((prev) => prev.filter((item) => item.id !== id));
  };

  const handleToggleComplete = (devotionalId: string) => {
    setCompletedIds((prev) =>
      prev.includes(devotionalId)
        ? prev.filter((id) => id !== devotionalId)
        : [...prev, devotionalId]
    );
  };

  const handleAskInChat = (prompt: string) => {
    setActiveScreen("chat");
    handleSendMessage(prompt);
  };

  const handleExportReflections = () => {
    const lines = [
      `# Archivo de reflexiones — FactosdeJesús`,
      `Lector: ${profile.name} (${profile.email})`,
      `Traducción preferida: ${settings.translation}`,
      "",
      ...reflections.flatMap((item) => [
        `## ${item.title}`,
        `${item.reference} · ${item.translation} · ${item.createdAt}`,
        "",
        item.content,
        "",
        "---",
        "",
      ]),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "factosdejesus-reflexiones.md";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const handleResetDefaults = () => {
    setSettings(DEFAULT_SETTINGS);
  };

  const handleSignOut = () => {
    setIsDrawerOpen(false);
    setProfile((prev) => ({ ...prev, isSignedIn: false }));
  };

  const handleSignIn = () => {
    setProfile((prev) => ({ ...prev, isSignedIn: true }));
    setActiveScreen("profile");
  };

  if (!profile.isSignedIn) {
    return (
      <div className="min-h-screen bg-alabaster text-ink flex flex-col">
        <header className="h-16 border-b border-limestone px-6 flex items-center justify-between max-w-6xl w-full mx-auto">
          <span className="font-serif text-2xl font-semibold text-ink">
            FactosdeJesús
          </span>
        </header>

        <main className="flex-1 flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-2xl bg-ivory border border-limestone p-8 text-center">
            <p className="text-xs tracking-widest uppercase text-stone font-medium">
              Sesión cerrada
            </p>
            <h1 className="font-serif text-3xl font-semibold text-ink mt-2">
              {profile.name === "Crear nombre de usuario"
                ? "Hasta pronto"
                : `Hasta pronto, ${profile.name.split(" ")[0]}`}
            </h1>
            <p className="text-sm leading-relaxed text-umber mt-3">
              Tus preferencias de lectura ({settings.translation}) y reflexiones
              permanecen resguardadas en este dispositivo.
            </p>

            <button
              type="button"
              onClick={handleSignIn}
              className="mt-7 w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-gold text-accent-ink hover:bg-gold-deep text-sm font-semibold transition-colors"
            >
              Volver a iniciar sesión
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-alabaster text-ink flex flex-col">
      <HeaderShell
        activeScreen={activeScreen}
        onSelectScreen={setActiveScreen}
        onOpenDrawer={() => setIsDrawerOpen(true)}
        onNewChat={handleNewChat}
        onOpenQRModal={() => openInstallModal("direct")}
        onOpenShareModal={() => openInstallModal("share")}
        theme={activeTheme}
        onToggleTheme={handleToggleTheme}
      />

      <NavigationDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        activeScreen={activeScreen}
        onSelectScreen={setActiveScreen}
        translation={settings.translation}
        profile={profile}
        onOpenQRModal={() => openInstallModal("direct")}
        onOpenShareModal={() => openInstallModal("share")}
        theme={activeTheme}
        onToggleTheme={handleToggleTheme}
      />

      <main className="flex-1 pb-20 md:pb-0">
        {activeScreen === "chat" && (
          <ChatView
            messages={messages}
            settings={settings}
            isSending={isSending}
            errorMessage={chatError}
            onSendMessage={handleSendMessage}
            onRetryLast={handleRetryLast}
            onSaveToReflections={handleSaveChatToReflections}
            savedMessageIds={savedMessageIds}
            onOpenProfile={() => setActiveScreen("profile")}
            onUpdateSettings={(next) =>
              setSettings((prev) => ({ ...prev, ...next }))
            }
            onOpenVoiceMode={() => setIsVoiceModeOpen(true)}
            onOpenImages={(seed) => {
              setImageSeedPrompt(seed);
              setActiveScreen("images");
            }}
            isVoiceModeOpen={isVoiceModeOpen}
          />
        )}

        {activeScreen === "devotional" && (
          <DevotionalView
            settings={settings}
            completedIds={completedIds}
            onToggleComplete={handleToggleComplete}
            reflections={reflections}
            onAddReflection={handleAddReflection}
            onUpdateReflection={handleUpdateReflection}
            onDeleteReflection={handleDeleteReflection}
            onAskInChat={handleAskInChat}
            onOpenProfile={() => setActiveScreen("profile")}
          />
        )}

        {activeScreen === "bible" && (
          <BibleView
            settings={settings}
            onSaveVerseToReflections={handleAddReflection}
            onAskInChat={handleAskInChat}
          />
        )}

        {activeScreen === "images" && (
          <ImageStudioView
            initialPrompt={imageSeedPrompt}
            onConsumeInitialPrompt={() => setImageSeedPrompt(undefined)}
          />
        )}

        {activeScreen === "profile" && (
          <ProfileSettingsView
            profile={profile}
            settings={settings}
            completedIds={completedIds}
            reflections={reflections}
            onUpdateProfile={(next) =>
              setProfile((prev) => ({ ...prev, ...next }))
            }
            onUpdateSettings={(next) =>
              setSettings((prev) => ({ ...prev, ...next }))
            }
            onExportReflections={handleExportReflections}
            onResetDefaults={handleResetDefaults}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {/* Always-visible mobile bottom navigation bar */}
      <nav
        aria-label="Navegación rápida móvil"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-alabaster/98 backdrop-blur-md border-t border-limestone grid grid-cols-5"
      >
        {(
          [
            { id: "chat" as const, label: "Chat", icon: MessageSquareText },
            { id: "bible" as const, label: "Biblia", icon: BookMarked },
            { id: "devotional" as const, label: "Devocional", icon: BookOpen },
            { id: "images" as const, label: "Imágenes", icon: ImagePlus },
            { id: "profile" as const, label: "Perfil", icon: User },
          ]
        ).map((item) => {
          const Icon = item.icon;
          const active = activeScreen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveScreen(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                active ? "text-gold-deep" : "text-stone hover:text-ink"
              }`}
            >
              <Icon
                className={`w-5 h-5 ${active ? "text-gold" : ""}`}
                strokeWidth={active ? 2.1 : 1.75}
              />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <AppInstallModal
        isOpen={isQRModalOpen}
        initialTab={installModalTab}
        onClose={() => setIsQRModalOpen(false)}
      />
      {!isVoiceModeOpen && (
        <MobileInstallBanner
          onOpenQRModal={() => openInstallModal("direct")}
        />
      )}
      <VoiceModeModal
        isOpen={isVoiceModeOpen}
        onClose={() => setIsVoiceModeOpen(false)}
        voice={settings.voiceName || "device"}
        onChangeVoice={(voiceName) =>
          setSettings((prev) => ({ ...prev, voiceName }))
        }
        translation={settings.translation}
        onSendVoiceMessage={handleSendVoiceMessage}
      />
      <OfflineIndicator />
    </div>
  );
}
