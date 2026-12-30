export type MainTab = 'home' | 'quran' | 'worship' | 'content' | 'account';

export type AppScreen =
  | 'home'
  | 'quran'
  | 'quran-listen'
  | 'khatma'
  | 'worship'
  | 'prayers'
  | 'qibla'
  | 'learn-prayer'
  | 'azkar'
  | 'tasbeeh'
  | 'repeat'
  | 'hadith'
  | 'stories'
  | 'encyclopedia'
  | 'radio'
  | 'tajweed'
  | 'memorize'
  | 'sheikh'
  | 'seasonal'
  | 'search'
  | 'settings'
  | 'account'
  | 'android-download'
  | 'offline-hub';

export type ThemeMode = 'light' | 'dark' | 'system';
export type MushafTheme = 'paper' | 'light' | 'night';
export type MushafFontFamily = 'amiri-quran' | 'amiri' | 'scheherazade' | 'noto-naskh';

export type PrayerKey = 'Fajr' | 'Sunrise' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';

export type AdhanMode = 'full' | 'short' | 'silent';

export interface CityOption {
  id: string;
  governorate: string;
  city: string;
  country: string;
  countryEn: string;
  cityEn: string;
  lat: number;
  lng: number;
  tzOffset: number; // standard hours offset
  method: number; // Aladhan method id (5 = Egypt)
}

export interface UserSettings {
  onboardingDone: boolean;
  tourDone: boolean;
  name: string;
  age: number | null;
  gender: 'male' | 'female' | '';
  cityId: string;
  useGps: boolean;
  gpsCoords: { lat: number; lng: number } | null;
  theme: ThemeMode;
  mushafTheme: MushafTheme;
  mushafFontFamily: MushafFontFamily;
  fontScale: number; // 0.9 to 1.4
  mushafFontSize: number; // 20 to 38
  notificationsEnabled: boolean;
  prayerModes: Record<Exclude<PrayerKey, 'Sunrise'>, AdhanMode>;
  adhanVoice: 'makkah' | 'madinah' | 'egypt' | 'alafasy';
  adhanBackgroundId?: 'kaaba' | 'nabawi' | 'lake' | 'oasis';
  adhanAnnouncementEnabled?: boolean;
  pinnedPrayerBarEnabled?: boolean;
  pinnedDhikrBarEnabled?: boolean;
  wifiOnlyDownload: boolean;
  defaultReciterId: string;
  defaultMaqamId: string;
  lastMushafPage: number;
  lastSurahRead: number;
  daylightSavingAdjust: boolean;
  tajweedReminderEnabled: boolean;
  tajweedReminderTime: string; // "HH:MM"
  khatmaReminderEnabled?: boolean;
  tasbeehVoiceEnabled: boolean;
  autoReadAloud: boolean;
  dhikrReminderEnabled: boolean;
  dhikrReminderIntervalMin: number;
  dhikrReminderRepeats: number;
  dhikrReminderPhrases: string[];
  dhikrReminderCustomPhrase: string;
  dhikrVoiceId?: string;
  dhikrStartTime?: string; // "HH:MM"
  dhikrEndTime?: string; // "HH:MM"
  dhikrSoundEnabled?: boolean;
  vibrationEnabled?: boolean;
  offlineDataQuotaMb?: number;
  mushafBookmarkPage?: number;
}

export interface PrayerTimesData {
  dateKey: string;
  gregorianLabel: string;
  hijriDay: number;
  hijriMonth: number;
  hijriMonthName: string;
  hijriYear: number;
  hijriLabel: string;
  timings: Record<PrayerKey, string>; // "HH:MM"
  source: 'api' | 'offline';
  cityName: string;
}

export interface KhatmaPlan {
  id: string;
  totalDays: number;
  startDate: string; // ISO
  reminderEnabled: boolean;
  reminderTime: string; // "HH:MM"
  completedDays: number[]; // 1..totalDays
  currentDay: number;
  active: boolean;
}

export interface BookmarkItem {
  id: string;
  type: 'ayah' | 'hadith' | 'dua' | 'story' | 'encyclopedia';
  title: string;
  text: string;
  source: string;
  meta?: Record<string, string | number>;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  updatedAt: string;
}

export interface DownloadedSurah {
  key: string; // `${reciterId}_${surahNumber}`
  reciterId: string;
  reciterName: string;
  surahNumber: number;
  surahName: string;
  url: string;
  sizeBytes: number;
  downloadedAt: string;
}

export interface SurahMeta {
  number: number;
  name: string;
  englishName: string;
  revelationType: 'Meccan' | 'Medinan';
  ayahCount: number;
  startPage: number;
  startJuz: number;
}

export interface ReciterInfo {
  id: string;
  name: string;
  region: 'egypt' | 'saudi' | 'arab';
  regionLabel: string;
  style: string;
  riwayah: string;
  baseUrl: string; // verified real MP3Quran or Archive.org folder ending with /
  verifiedMaqamNotes: string; // Kept for backward compatibility: describes verified recitation style
  styleCharacter?: string; // Vocal performance character (e.g., هادئ خاشع، قوي مهيب)
  famousRecordings?: string[]; // Known famous surahs / recordings
  audioQuality?: string; // e.g., 'MP3 نقي (128kbps)'
  era?: 'classic' | 'contemporary';
  sourceLabel?: string; // Honest verified source attribution
  availableSurahs?: number[]; // Present when a verified archive has partial surahs
  maqamTags?: string[];
}

export interface MaqamInfo {
  id: string;
  name: string;
  mood: string;
  description: string;
  characteristic: string;
  famousReciters: string;
  availabilityNote: string;
}

export interface DuaItem {
  id: string;
  category: string;
  text: string;
  source: string;
  authenticity: 'قرآن كريم' | 'متفق عليه' | 'صحيح' | 'حسن' | 'مأثور' | 'دعاء عام';
  meaning: string;
  repeat: number;
}

export interface HadithItem {
  id: string;
  category: string;
  text: string;
  narrator: string;
  source: string;
  number?: string;
  grade: 'متفق عليه' | 'صحيح' | 'حسن' | 'حسن صحيح';
  explanation: string;
  benefits: string;
}

export interface RadioStation {
  id: string;
  name: string;
  url: string;
  category: string;
  country: string;
}

export interface SeasonalOccasion {
  id: string;
  title: string;
  subtitle: string;
  hijriMonth: number;
  hijriStartDay: number;
  hijriEndDay: number;
  daysUntil: number; // 0 if currently active, 1..10 if approaching
  isActiveNow: boolean;
  description: string;
  highlights: { title: string; detail: string }[];
  duas: { text: string; source: string }[];
}
