export type AppScreen = "chat" | "devotional" | "images" | "profile";

export type BibleTranslation = "RVR1960" | "NVI" | "LBLA";

export type VoiceName =
  | "Kore"
  | "Zephyr"
  | "Puck"
  | "Charon"
  | "Fenrir"
  | "device";

export interface UserProfile {
  name: string;
  email: string;
  bio: string;
  avatarUrl: string;
  isSignedIn: boolean;
}

export interface ReadingSettings {
  translation: BibleTranslation;
  dailyReminder: boolean;
  reminderTime: string;
  showHistoricalNotes: boolean;
  largeReadingFont: boolean;
  includeScriptureRefs: boolean;
  voiceName?: VoiceName;
  autoReadReplies?: boolean;
  theme?: "light" | "dark";
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  translation: BibleTranslation;
  createdAt: string;
}

export interface SavedReflection {
  id: string;
  title: string;
  content: string;
  reference: string;
  source: "personal" | "chat";
  translation: BibleTranslation;
  createdAt: string;
}

export interface DevotionalEntry {
  id: string;
  dayLabel: string;
  dateLabel: string;
  title: string;
  subtitle: string;
  reference: string;
  readTime: string;
  location: string;
  verses: Record<BibleTranslation, string>;
  historicalFactTitle: string;
  historicalFact: string;
  reflectionParagraphs: string[];
  prayerPrompt: string;
}
