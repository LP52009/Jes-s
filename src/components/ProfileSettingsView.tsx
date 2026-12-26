import { useState } from "react";
import {
  Check,
  ChevronRight,
  Download,
  History,
  Info,
  LogOut,
  Pencil,
  ShieldCheck,
  X,
} from "lucide-react";
import { DEVOTIONALS, TRANSLATION_OPTIONS } from "../data/devotionals";
import { AppQRPanel } from "./AppInstallModal";
import { VOICE_OPTIONS } from "./VoiceModeModal";
import type {
  BibleTranslation,
  ReadingSettings,
  SavedReflection,
  UserProfile,
  VoiceName,
} from "../types";

interface ProfileSettingsViewProps {
  profile: UserProfile;
  settings: ReadingSettings;
  completedIds: string[];
  reflections: SavedReflection[];
  onUpdateProfile: (next: Partial<UserProfile>) => void;
  onUpdateSettings: (next: Partial<ReadingSettings>) => void;
  onExportReflections: () => void;
  onResetDefaults: () => void;
  onSignOut: () => void;
}

type InfoModalType = "history" | "privacy" | "about" | "signout" | null;

function getInitials(name: string): string {
  if (!name.trim() || name === "Crear nombre de usuario") return "FJ";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "FJ";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

interface SettingToggleRowProps {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

function SettingToggleRow({
  id,
  label,
  description,
  checked,
  onToggle,
}: SettingToggleRowProps) {
  return (
    <div className="py-4 px-5 sm:px-6 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <label
          htmlFor={id}
          className="text-sm font-semibold text-[#1F1A14] block cursor-pointer"
        >
          {label}
        </label>
        <p className="text-xs text-[#847868] mt-1 leading-relaxed">
          {description}
        </p>
      </div>

      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={onToggle}
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-150 ${
          checked
            ? "bg-[#A67C2E] border-[#805C1B]"
            : "bg-[#EAE2D6] border-[#D8CEBE]"
        }`}
      >
        <span
          className={`inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-150 ${
            checked ? "translate-x-6" : "translate-x-1"
          }`}
        />
      </button>
    </div>
  );
}

export function ProfileSettingsView({
  profile,
  settings,
  completedIds,
  reflections,
  onUpdateProfile,
  onUpdateSettings,
  onExportReflections,
  onResetDefaults,
  onSignOut,
}: ProfileSettingsViewProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState(profile.name);
  const [draftEmail, setDraftEmail] = useState(profile.email);
  const [draftBio, setDraftBio] = useState(profile.bio);
  const [activeModal, setActiveModal] = useState<InfoModalType>(null);
  const [exportConfirmed, setExportConfirmed] = useState(false);

  const activeTranslationMeta =
    TRANSLATION_OPTIONS.find((item) => item.id === settings.translation) ??
    TRANSLATION_OPTIONS[0];

  const streakDays = Math.max(completedIds.length, 1);

  const handleSaveProfile = (event: React.FormEvent) => {
    event.preventDefault();
    onUpdateProfile({
      name: draftName.trim() || profile.name,
      email: draftEmail.trim() || profile.email,
      bio: draftBio.trim() || profile.bio,
    });
    setIsEditingProfile(false);
  };

  const handleCancelProfile = () => {
    setDraftName(profile.name);
    setDraftEmail(profile.email);
    setDraftBio(profile.bio);
    setIsEditingProfile(false);
  };

  const handleTriggerExport = () => {
    onExportReflections();
    setExportConfirmed(true);
    window.setTimeout(() => setExportConfirmed(false), 2400);
  };

  return (
    <section
      aria-label="Perfil y Ajustes"
      className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10"
    >
      {/* Page Title */}
      <header className="mb-8">
        <p className="text-xs tracking-widest uppercase text-[#847868] font-medium">
          Cuenta y preferencias
        </p>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1F1A14] mt-1.5 [text-wrap:balance]">
          Perfil y Ajustes
        </h1>
        <p className="text-sm text-[#5C5246] mt-1.5">
          Personaliza tu traducción bíblica, recordatorios diarios y notas de
          estudio.
        </p>
      </header>

      <div className="space-y-8">
        {/* 1. User Identity Card */}
        <section
          aria-labelledby="identity-heading"
          className="rounded-2xl bg-[#FDFBF7] border border-[#E5DDD0] overflow-hidden"
        >
          <div className="p-6 sm:p-7">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="flex items-center gap-4 sm:gap-5">
                {profile.avatarUrl && !avatarFailed ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.name}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border border-[#DFC99B] shrink-0"
                  />
                ) : (
                  <span className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#F5ECD8] border border-[#DFC99B] text-[#805C1B] font-serif text-2xl font-semibold flex items-center justify-center shrink-0">
                    {getInitials(profile.name)}
                  </span>
                )}

                <div className="min-w-0">
                  {profile.name === "Crear nombre de usuario" ? (
                    <h2 id="identity-heading">
                      <button
                        type="button"
                        onClick={() => {
                          setDraftName("");
                          setDraftEmail(profile.email);
                          setDraftBio(profile.bio);
                          setIsEditingProfile(true);
                        }}
                        className="font-serif text-2xl font-semibold text-[#805C1B] hover:text-[#1F1A14] underline decoration-[#DFC99B] underline-offset-4 transition-colors text-left"
                      >
                        Crear nombre de usuario
                      </button>
                    </h2>
                  ) : (
                    <h2
                      id="identity-heading"
                      className="font-serif text-2xl font-semibold text-[#1F1A14] truncate"
                    >
                      {profile.name}
                    </h2>
                  )}
                  <p className="text-sm text-[#5C5246] truncate">
                    {profile.email}
                  </p>
                  <p className="text-xs text-[#847868] mt-1">{profile.bio}</p>
                </div>
              </div>

              {!isEditingProfile && (
                <button
                  type="button"
                  onClick={() => {
                    setDraftName(
                      profile.name === "Crear nombre de usuario"
                        ? ""
                        : profile.name
                    );
                    setDraftEmail(profile.email);
                    setDraftBio(profile.bio);
                    setIsEditingProfile(true);
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] hover:border-[#DFC99B] text-xs font-semibold text-[#1F1A14] flex items-center justify-center gap-2 transition-colors self-start sm:self-center whitespace-nowrap shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#805C1B]" />
                  <span>
                    {profile.name === "Crear nombre de usuario"
                      ? "Crear nombre"
                      : "Editar perfil"}
                  </span>
                </button>
              )}
            </div>

            {isEditingProfile && (
              <form
                onSubmit={handleSaveProfile}
                className="mt-6 pt-6 border-t border-[#EAE2D6] grid grid-cols-1 sm:grid-cols-2 gap-4"
              >
                <div>
                  <label
                    htmlFor="profile-name"
                    className="text-xs font-medium text-[#5C5246] block mb-1.5"
                  >
                    Nombre de usuario
                  </label>
                  <input
                    id="profile-name"
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    placeholder="Escribe tu nombre de usuario"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#E5DDD0] focus:border-[#A67C2E] focus:outline-none text-sm text-[#1F1A14]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="profile-email"
                    className="text-xs font-medium text-[#5C5246] block mb-1.5"
                  >
                    Correo electrónico
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    value={draftEmail}
                    onChange={(e) => setDraftEmail(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#E5DDD0] focus:border-[#A67C2E] focus:outline-none text-sm text-[#1F1A14]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="profile-bio"
                    className="text-xs font-medium text-[#5C5246] block mb-1.5"
                  >
                    Nota de estudio
                  </label>
                  <input
                    id="profile-bio"
                    type="text"
                    value={draftBio}
                    onChange={(e) => setDraftBio(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FAF7F2] border border-[#E5DDD0] focus:border-[#A67C2E] focus:outline-none text-sm text-[#1F1A14]"
                  />
                </div>
                <div className="sm:col-span-2 flex items-center gap-3 pt-1">
                  <button
                    type="submit"
                    className="min-h-[42px] px-5 py-2 rounded-xl bg-[#A67C2E] text-white hover:bg-[#805C1B] text-xs font-semibold transition-colors"
                  >
                    Guardar cambios
                  </button>
                  <button
                    type="button"
                    onClick={handleCancelProfile}
                    className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium text-[#5C5246] hover:bg-[#F3EDE2] transition-colors"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Hairline-divided reading metrics */}
          <div className="grid grid-cols-3 border-t border-[#EAE2D6] divide-x divide-[#EAE2D6] bg-[#FAF7F2]/60">
            <div className="px-4 sm:px-6 py-4">
              <p className="text-xs text-[#847868]">Racha activa</p>
              <p className="font-serif text-2xl font-semibold text-[#1F1A14] tabular-nums mt-0.5">
                {streakDays} {streakDays === 1 ? "día" : "días"}
              </p>
            </div>
            <div className="px-4 sm:px-6 py-4">
              <p className="text-xs text-[#847868]">Devocionales</p>
              <p className="font-serif text-2xl font-semibold text-[#1F1A14] tabular-nums mt-0.5">
                {completedIds.length} / {DEVOTIONALS.length}
              </p>
            </div>
            <div className="px-4 sm:px-6 py-4">
              <p className="text-xs text-[#847868]">Reflexiones</p>
              <p className="font-serif text-2xl font-semibold text-[#1F1A14] tabular-nums mt-0.5">
                {reflections.length}
              </p>
            </div>
          </div>
        </section>

        {/* 2. Interactive Bible Translation Selector */}
        <section aria-labelledby="translation-heading">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3.5">
            <div>
              <h2
                id="translation-heading"
                className="font-serif text-2xl font-semibold text-[#1F1A14]"
              >
                Traducción bíblica preferida
              </h2>
              <p className="text-xs text-[#847868] mt-0.5">
                Se aplica en Devocional y Reflexiones y en las citas de
                FactosdeJesús Chat.
              </p>
            </div>
          </div>

          <div
            role="radiogroup"
            aria-label="Seleccionar traducción bíblica"
            className="grid grid-cols-1 sm:grid-cols-3 gap-3.5"
          >
            {TRANSLATION_OPTIONS.map((option) => {
              const isSelected = settings.translation === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() =>
                    onUpdateSettings({
                      translation: option.id as BibleTranslation,
                    })
                  }
                  className={`p-5 rounded-2xl text-left transition-colors duration-150 border flex flex-col justify-between gap-3 ${
                    isSelected
                      ? "bg-[#F5ECD8]/65 border-[#A67C2E]"
                      : "bg-[#FDFBF7] border-[#E5DDD0] hover:border-[#D3C4AE]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold tracking-tight text-[#1F1A14]">
                      {option.shortName}
                    </span>
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center border ${
                        isSelected
                          ? "bg-[#A67C2E] border-[#805C1B] text-white"
                          : "border-[#CBBFA9] bg-transparent"
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" strokeWidth={2.5} />}
                    </span>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-[#5C5246]">
                      {option.fullName}
                    </p>
                    <p className="text-xs text-[#847868] mt-1 leading-relaxed">
                      {option.editorialNote}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Live sample preview of active translation */}
          <div className="mt-3.5 px-5 py-4 rounded-xl bg-[#FAF7F2] border border-[#E5DDD0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-medium text-[#805C1B]">
                Vista previa · {activeTranslationMeta.sampleReference} (
                {activeTranslationMeta.shortName})
              </p>
              <p className="font-serif italic text-base sm:text-lg text-[#1F1A14] mt-1">
                “{activeTranslationMeta.sampleText}”
              </p>
            </div>
          </div>
        </section>

        {/* 3. Reading and Reminder Toggles */}
        <section aria-labelledby="reading-toggles-heading">
          <h2
            id="reading-toggles-heading"
            className="font-serif text-2xl font-semibold text-[#1F1A14] mb-3.5"
          >
            Lectura y recordatorios
          </h2>

          <div className="rounded-2xl bg-[#FDFBF7] border border-[#E5DDD0] divide-y divide-[#EAE2D6]">
            <div>
              <SettingToggleRow
                id="toggle-daily-reminder"
                label="Recordatorio diario matutino"
                description="Recibe un aviso suave para leer el devocional y el facto histórico del día."
                checked={settings.dailyReminder}
                onToggle={() =>
                  onUpdateSettings({ dailyReminder: !settings.dailyReminder })
                }
              />
              {settings.dailyReminder && (
                <div className="px-5 sm:px-6 pb-4 flex flex-wrap items-center justify-between gap-3">
                  <label
                    htmlFor="reminder-time"
                    className="text-xs font-medium text-[#5C5246]"
                  >
                    Hora del recordatorio
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    {["07:00", "08:00", "21:00"].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onUpdateSettings({ reminderTime: preset })}
                        className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium tabular-nums border transition-colors ${
                          settings.reminderTime === preset
                            ? "bg-[#F5ECD8] border-[#A67C2E] text-[#805C1B]"
                            : "bg-[#FAF7F2] border-[#E5DDD0] text-[#5C5246] hover:text-[#1F1A14]"
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                    <input
                      id="reminder-time"
                      type="time"
                      value={settings.reminderTime}
                      onChange={(e) =>
                        onUpdateSettings({ reminderTime: e.target.value })
                      }
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#FAF7F2] border border-[#E5DDD0] text-xs font-medium text-[#1F1A14] tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>

            <SettingToggleRow
              id="toggle-historical-notes"
              label="Notas históricas y arqueológicas"
              description="Muestra contexto del siglo I en el devocional diario y en las respuestas del chat."
              checked={settings.showHistoricalNotes}
              onToggle={() =>
                onUpdateSettings({
                  showHistoricalNotes: !settings.showHistoricalNotes,
                })
              }
            />

            <SettingToggleRow
              id="toggle-large-font"
              label="Tipografía de lectura ampliada"
              description="Aumenta el tamaño de los párrafos de lectura en Devocional y FactosdeJesús Chat."
              checked={settings.largeReadingFont}
              onToggle={() =>
                onUpdateSettings({
                  largeReadingFont: !settings.largeReadingFont,
                })
              }
            />

            <SettingToggleRow
              id="toggle-scripture-refs"
              label="Citas bíblicas verificadas"
              description="Incluye libro, capítulo y versículo de referencia en cada respuesta del chat."
              checked={settings.includeScriptureRefs}
              onToggle={() =>
                onUpdateSettings({
                  includeScriptureRefs: !settings.includeScriptureRefs,
                })
              }
            />

            <div>
              <SettingToggleRow
                id="toggle-auto-read"
                label="Leer respuestas en voz alta automáticamente"
                description="Reproduce con voz natural cada nueva respuesta en FactosdeJesús Chat."
                checked={Boolean(settings.autoReadReplies)}
                onToggle={() =>
                  onUpdateSettings({
                    autoReadReplies: !settings.autoReadReplies,
                  })
                }
              />
              <div className="px-5 sm:px-6 pb-4 flex flex-wrap items-center justify-between gap-3">
                <label
                  htmlFor="assistant-voice"
                  className="text-xs font-medium text-[#5C5246]"
                >
                  Voz del asistente
                </label>
                <select
                  id="assistant-voice"
                  value={settings.voiceName || "Kore"}
                  onChange={(e) =>
                    onUpdateSettings({ voiceName: e.target.value as VoiceName })
                  }
                  className="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#FAF7F2] border border-[#E5DDD0] text-xs font-medium text-[#1F1A14] focus:border-[#A67C2E] focus:outline-none"
                >
                  {VOICE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} · {opt.tone}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </section>

        {/* 4. Mobile App & QR Code */}
        <section aria-labelledby="app-qr-heading">
          <h2
            id="app-qr-heading"
            className="font-serif text-2xl font-semibold text-[#1F1A14] mb-3.5"
          >
            Aplicación móvil y código QR
          </h2>
          <AppQRPanel />
        </section>

        {/* 5. Account Links */}
        <section aria-labelledby="account-links-heading">
          <h2
            id="account-links-heading"
            className="font-serif text-2xl font-semibold text-[#1F1A14] mb-3.5"
          >
            Cuenta y archivo
          </h2>

          <div className="rounded-2xl bg-[#FDFBF7] border border-[#E5DDD0] divide-y divide-[#EAE2D6]">
            <button
              type="button"
              onClick={handleTriggerExport}
              className="w-full min-h-[58px] px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#FAF7F2] transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Download
                  className="w-4 h-4 text-[#805C1B] shrink-0"
                  strokeWidth={1.75}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1F1A14]">
                    {exportConfirmed
                      ? "Archivo descargado correctamente"
                      : "Exportar mis reflexiones"}
                  </p>
                  <p className="text-xs text-[#847868] truncate">
                    Descarga tus notas guardadas y apuntes del chat en formato
                    Markdown
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#847868] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActiveModal("history")}
              className="w-full min-h-[58px] px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#FAF7F2] transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <History
                  className="w-4 h-4 text-[#805C1B] shrink-0"
                  strokeWidth={1.75}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1F1A14]">
                    Historial de lecturas
                  </p>
                  <p className="text-xs text-[#847868] truncate">
                    Revisa los devocionales completados y tu racha actual
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#847868] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActiveModal("privacy")}
              className="w-full min-h-[58px] px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#FAF7F2] transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <ShieldCheck
                  className="w-4 h-4 text-[#805C1B] shrink-0"
                  strokeWidth={1.75}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1F1A14]">
                    Privacidad y almacenamiento
                  </p>
                  <p className="text-xs text-[#847868] truncate">
                    Cómo se guardan tus preferencias y notas en este dispositivo
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#847868] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setActiveModal("about")}
              className="w-full min-h-[58px] px-5 sm:px-6 py-3.5 flex items-center justify-between gap-4 text-left hover:bg-[#FAF7F2] transition-colors"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Info
                  className="w-4 h-4 text-[#805C1B] shrink-0"
                  strokeWidth={1.75}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1F1A14]">
                    Acerca de FactosdeJesús
                  </p>
                  <p className="text-xs text-[#847868] truncate">
                    Enfoque histórico, traducciones bíblicas y criterio editorial
                  </p>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-[#847868] shrink-0" />
            </button>
          </div>
        </section>

        {/* 5. Isolated Sign-Out Action */}
        <div className="pt-6 border-t border-[#E5DDD0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-sm font-semibold text-[#1F1A14]">
              Sesión en este dispositivo
            </p>
            <p className="text-xs text-[#847868] mt-0.5">
              Tus preferencias y reflexiones permanecen guardadas localmente.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setActiveModal("signout")}
            className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#DFC0BB] bg-[#FDFBF7] hover:bg-[#FDF4F2] text-sm font-semibold text-[#8C3428] flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.75} />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </div>

      {/* Contextual Dialogs for Account Links & Sign-Out */}
      {activeModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1F1A14]/40 backdrop-blur-[2px]"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#FDFBF7] border border-[#E5DDD0] p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <h3 className="font-serif text-2xl font-semibold text-[#1F1A14]">
                {activeModal === "history" && "Historial de lecturas"}
                {activeModal === "privacy" && "Privacidad y almacenamiento"}
                {activeModal === "about" && "Acerca de FactosdeJesús"}
                {activeModal === "signout" && "¿Cerrar sesión?"}
              </h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Cerrar ventana"
                className="min-h-[36px] min-w-[36px] -mr-1 flex items-center justify-center rounded-lg text-[#5C5246] hover:bg-[#F3EDE2]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeModal === "history" && (
              <div className="mt-4 space-y-3">
                <p className="text-sm text-[#5C5246]">
                  Has completado{" "}
                  <strong className="text-[#1F1A14] tabular-nums">
                    {completedIds.length} de {DEVOTIONALS.length}
                  </strong>{" "}
                  lecturas devocionales disponibles.
                </p>
                <ul className="divide-y divide-[#EAE2D6] border-y border-[#EAE2D6]">
                  {DEVOTIONALS.map((entry) => {
                    const done = completedIds.includes(entry.id);
                    return (
                      <li
                        key={entry.id}
                        className="py-2.5 flex items-center justify-between gap-3 text-sm"
                      >
                        <span className="text-[#1F1A14] truncate">
                          {entry.title}
                        </span>
                        <span
                          className={`text-xs font-medium shrink-0 ${
                            done ? "text-[#805C1B]" : "text-[#847868]"
                          }`}
                        >
                          {done ? "Completado" : "Pendiente"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {activeModal === "privacy" && (
              <div className="mt-4 space-y-4">
                <p className="text-sm leading-relaxed text-[#5C5246]">
                  Tu perfil, tu selección de traducción bíblica (RVR1960, NVI,
                  LBLA) y tus reflexiones personales se guardan exclusivamente en
                  el almacenamiento local de tu navegador. Las preguntas de
                  FactosdeJesús Chat se envían al servidor sin retener historial
                  personal.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onResetDefaults();
                    setActiveModal(null);
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] hover:border-[#A67C2E] text-xs font-semibold text-[#1F1A14]"
                >
                  Restablecer ajustes predeterminados
                </button>
              </div>
            )}

            {activeModal === "about" && (
              <div className="mt-4 space-y-3 text-sm leading-relaxed text-[#5C5246]">
                <p>
                  <strong className="text-[#1F1A14]">FactosdeJesús</strong> reúne
                  lectura devocional diaria, diario de reflexiones y consulta
                  histórica sobre la vida de Jesús de Nazaret en el siglo I.
                </p>
                <p>
                  Soporta las traducciones RVR1960, NVI y LBLA, integrando
                  hallazgos arqueológicos de Galilea y Judea para enriquecer la
                  lectura cotidiana.
                </p>
              </div>
            )}

            {activeModal === "signout" && (
              <div className="mt-4 space-y-5">
                <p className="text-sm leading-relaxed text-[#5C5246]">
                  Puedes volver a entrar en cualquier momento con tus ajustes y
                  reflexiones intactas en este dispositivo.
                </p>
                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="min-h-[42px] px-4 py-2 rounded-xl text-sm font-medium text-[#5C5246] hover:bg-[#F3EDE2]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      onSignOut();
                    }}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#8C3428] text-white hover:bg-[#70281E] text-sm font-semibold"
                  >
                    Cerrar sesión
                  </button>
                </div>
              </div>
            )}

            {activeModal !== "signout" && (
              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  onClick={() => setActiveModal(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#1F1A14] text-[#FAF7F2] text-xs font-semibold"
                >
                  Entendido
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
