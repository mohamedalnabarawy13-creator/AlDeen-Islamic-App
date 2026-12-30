import {
  BookmarkItem,
  ChatSession,
  DownloadedSurah,
  KhatmaPlan,
  UserSettings,
} from '../types/app';

const KEYS = {
  settings: 'aldeen_settings_v1',
  khatma: 'aldeen_khatma_v1',
  bookmarks: 'aldeen_bookmarks_v1',
  chats: 'aldeen_sheikh_chats_v1',
  downloads: 'aldeen_downloads_v1',
  tasbeeh: 'aldeen_tasbeeh_v1',
  quranCachePrefix: 'aldeen_quran_p_',
  prayerCachePrefix: 'aldeen_prayer_',
  fastingLog: 'aldeen_ramadan_fasting_v1',
  tajweedDone: 'aldeen_tajweed_done_v1',
  memorizeStats: 'aldeen_memorize_v1',
  readingHistory: 'aldeen_reading_history_v1',
  dailyGoal: 'aldeen_daily_goal_v1',
};

export const DEFAULT_SETTINGS: UserSettings = {
  onboardingDone: false,
  tourDone: false,
  name: '',
  age: null,
  gender: '',
  cityId: 'eg-cairo',
  useGps: false,
  gpsCoords: null,
  theme: 'light',
  mushafTheme: 'paper',
  mushafFontFamily: 'amiri-quran',
  fontScale: 1,
  mushafFontSize: 26,
  notificationsEnabled: false,
  prayerModes: {
    Fajr: 'full',
    Dhuhr: 'full',
    Asr: 'full',
    Maghrib: 'full',
    Isha: 'full',
  },
  adhanVoice: 'makkah',
  adhanBackgroundId: 'kaaba',
  adhanAnnouncementEnabled: true,
  pinnedPrayerBarEnabled: true,
  pinnedDhikrBarEnabled: false,
  wifiOnlyDownload: true,
  defaultReciterId: 'minshawi',
  defaultMaqamId: 'nahawand',
  lastMushafPage: 1,
  lastSurahRead: 1,
  daylightSavingAdjust: false,
  tajweedReminderEnabled: true,
  tajweedReminderTime: '18:00',
  khatmaReminderEnabled: true,
  tasbeehVoiceEnabled: false,
  autoReadAloud: true,
  dhikrReminderEnabled: false,
  dhikrReminderIntervalMin: 15,
  dhikrReminderRepeats: 1,
  dhikrReminderPhrases: [
    'اللهم صلِّ على سيّدنا محمد',
    'سبحان الله وبحمده',
  ],
  dhikrReminderCustomPhrase: '',
  dhikrStartTime: '07:00',
  dhikrEndTime: '23:00',
  dhikrSoundEnabled: true,
  vibrationEnabled: true,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota full or private mode
  }
}

export const storage = {
  getSettings(): UserSettings {
    const saved = readJson<Partial<UserSettings>>(KEYS.settings, {});
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      prayerModes: { ...DEFAULT_SETTINGS.prayerModes, ...(saved.prayerModes || {}) },
    };
  },
  saveSettings(settings: UserSettings): void {
    writeJson(KEYS.settings, settings);
  },
  getKhatma(): KhatmaPlan | null {
    return readJson<KhatmaPlan | null>(KEYS.khatma, null);
  },
  saveKhatma(plan: KhatmaPlan | null): void {
    writeJson(KEYS.khatma, plan);
  },
  getBookmarks(): BookmarkItem[] {
    return readJson<BookmarkItem[]>(KEYS.bookmarks, []);
  },
  saveBookmarks(items: BookmarkItem[]): void {
    writeJson(KEYS.bookmarks, items);
  },
  getChatSessions(): ChatSession[] {
    return readJson<ChatSession[]>(KEYS.chats, []);
  },
  saveChatSessions(sessions: ChatSession[]): void {
    writeJson(KEYS.chats, sessions);
  },
  getDownloads(): DownloadedSurah[] {
    return readJson<DownloadedSurah[]>(KEYS.downloads, []);
  },
  saveDownloads(items: DownloadedSurah[]): void {
    writeJson(KEYS.downloads, items);
  },
  getTajweedDone(): string[] {
    return readJson<string[]>(KEYS.tajweedDone, []);
  },
  saveTajweedDone(ids: string[]): void {
    writeJson(KEYS.tajweedDone, ids);
  },
  getFastingLog(): Record<string, boolean> {
    return readJson<Record<string, boolean>>(KEYS.fastingLog, {});
  },
  saveFastingLog(log: Record<string, boolean>): void {
    writeJson(KEYS.fastingLog, log);
  },
  getMemorizeStats(): { checked: number; perfect: number; planDailyPages: number; streak: number } {
    return readJson(KEYS.memorizeStats, { checked: 0, perfect: 0, planDailyPages: 1, streak: 0 });
  },
  saveMemorizeStats(stats: { checked: number; perfect: number; planDailyPages: number; streak: number }): void {
    writeJson(KEYS.memorizeStats, stats);
  },
  getReadingHistory(): Array<{ surah: number; page: number; date: string }> {
    return readJson(KEYS.readingHistory, []);
  },
  saveReadingHistory(items: Array<{ surah: number; page: number; date: string }>): void {
    writeJson(KEYS.readingHistory, items.slice(0, 30));
  },
  getTasbeehState(): { phraseIdx: number; count: number; target: number; total: number } {
    return readJson(KEYS.tasbeeh, { phraseIdx: 0, count: 0, target: 33, total: 0 });
  },
  saveTasbeehState(state: { phraseIdx: number; count: number; target: number; total: number }): void {
    writeJson(KEYS.tasbeeh, state);
  },
  getDailyGoalProgress(dateKey: string): number {
    const map = readJson<Record<string, number>>(KEYS.dailyGoal, {});
    return typeof map[dateKey] === 'number' ? Math.max(0, Math.min(100, map[dateKey])) : 0;
  },
  saveDailyGoalProgress(dateKey: string, percent: number): void {
    const map = readJson<Record<string, number>>(KEYS.dailyGoal, {});
    map[dateKey] = Math.max(0, Math.min(100, Math.round(percent)));
    writeJson(KEYS.dailyGoal, map);
  },
  getCachedQuranPage<T>(page: number): T | null {
    return readJson<T | null>(`${KEYS.quranCachePrefix}${page}`, null);
  },
  setCachedQuranPage<T>(page: number, data: T): void {
    writeJson(`${KEYS.quranCachePrefix}${page}`, data);
  },
  getCachedPrayer<T>(cacheKey: string): T | null {
    return readJson<T | null>(`${KEYS.prayerCachePrefix}${cacheKey}`, null);
  },
  setCachedPrayer<T>(cacheKey: string, data: T): void {
    writeJson(`${KEYS.prayerCachePrefix}${cacheKey}`, data);
  },
  estimateStorageBytes(): number {
    let total = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('aldeen_')) {
          const val = localStorage.getItem(key) || '';
          total += (key.length + val.length) * 2;
        }
      }
    } catch {
      return 0;
    }
    return total;
  },
  clearCaches(): void {
    try {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith(KEYS.quranCachePrefix) || key.startsWith(KEYS.prayerCachePrefix))) {
          toRemove.push(key);
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // ignore
    }
  },
};

// Audio offline caching using Cache API (verified real bytes, never fake entries!)
const AUDIO_CACHE_NAME = 'aldeen-quran-audio-v1';

export async function downloadSurahAudio(
  url: string,
  meta: Omit<DownloadedSurah, 'sizeBytes' | 'downloadedAt'>,
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void
): Promise<DownloadedSurah> {
  if (!('caches' in window)) {
    throw new Error('متصفحك لا يدعم حفظ الصوتيات للعمل دون إنترنت.');
  }
  const response = await fetch(url, { mode: 'cors' });
  if (!response.ok) {
    throw new Error('تعذر تنزيل السورة من الخادم الآن.');
  }

  const totalBytes = Number(response.headers.get('content-length') || 0);
  const contentType = response.headers.get('content-type') || 'audio/mpeg';
  let blob: Blob;

  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        if (onProgress) {
          const pct = totalBytes > 0 ? Math.min(99, Math.round((loaded / totalBytes) * 100)) : 50;
          onProgress(pct, loaded, totalBytes);
        }
      }
    }

    if (totalBytes > 0 && loaded < totalBytes * 0.95) {
      throw new Error('انقطع التنزيل قبل اكتمال السورة، يرجى إعادة المحاولة.');
    }

    const combined = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    blob = new Blob([combined], { type: contentType });
  } else {
    blob = await response.blob();
  }

  if (blob.size < 1024) {
    throw new Error('الملف الذي تم تنزيله غير مكتمل، يرجى المحاولة مرة أخرى.');
  }

  onProgress?.(100, blob.size, blob.size);

  const cache = await caches.open(AUDIO_CACHE_NAME);
  await cache.put(url, new Response(blob, { headers: { 'Content-Type': contentType } }));

  const record: DownloadedSurah = {
    ...meta,
    sizeBytes: blob.size,
    downloadedAt: new Date().toISOString(),
  };
  const existing = storage.getDownloads().filter((d) => d.key !== meta.key);
  storage.saveDownloads([record, ...existing]);
  return record;
}

export async function getOfflineAudioObjectUrl(url: string): Promise<string | null> {
  if (!('caches' in window)) return null;
  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const match = await cache.match(url);
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function removeDownloadedAudio(key: string, url: string): Promise<void> {
  if ('caches' in window) {
    try {
      const cache = await caches.open(AUDIO_CACHE_NAME);
      await cache.delete(url);
    } catch {
      // ignore
    }
  }
  const remaining = storage.getDownloads().filter((d) => d.key !== key);
  storage.saveDownloads(remaining);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ك.ب`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} م.ب`;
}
