import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Compass,
  HardDrive,
  Home,
  Library,
  RefreshCw,
  Search,
  Settings,
  User,
  WifiOff,
} from 'lucide-react';
import { AzkarView } from './components/AzkarView';
import { OfflineBanner, PWAInstallButton, ResilientImage } from './components/CommonUI';
import { ContentHubView, EncyclopediaView, StoriesView } from './components/ContentViews';
import { DataDownloadGate, isCoreDataReady } from './components/DataDownloadGate';
import { HadithView } from './components/HadithView';
import { HomeView } from './components/HomeView';
import { InteractiveGuide } from './components/InteractiveGuide';
import { KhatmaView } from './components/KhatmaView';
import { MemorizeView, TajweedView } from './components/LearningViews';
import { isNotificationsGateDone, NotificationsGate } from './components/NotificationsGate';
import { OfflineHubView } from './components/OfflineHubView';
import { OnboardingFlow } from './components/OnboardingFlow';
import { AdhanOverlay, DhikrReminderBanner } from './components/Overlays';
import { QuranListenFlow } from './components/QuranListenFlow';
import { QuranMushafView } from './components/QuranMushafView';
import { RadioView } from './components/RadioView';
import {
  AccountView,
  AndroidDownloadView,
  GlobalSearchView,
  SettingsView,
} from './components/SearchSettingsViews';
import { SheikhChatView } from './components/SheikhChatView';
import { TasbeehView } from './components/TasbeehView';
import {
  LearnPrayerView,
  PrayerTimesView,
  QiblaView,
  SeasonalOccasionsView,
  WorshipHubView,
} from './components/WorshipViews';
import { getAdhanBackground } from './data/adhanConfig';
import { APP_ASSETS } from './data/assets';
import { getCityById } from './data/cities';
import { RepeatReminderView } from './components/RepeatReminderView';
import {
  scheduleNativeDhikrNotifications,
  scheduleNativeKhatmaNotification,
  scheduleNativePrayerNotifications,
  scheduleNativeTajweedNotification,
  syncNativeAdhanConfig,
  syncNativeDhikrConfig,
  syncNativeOngoingPrayerBar,
  syncNativePinnedBars,
} from './services/nativeNotifications';
import {
  fetchPrayerTimes,
  formatTimeArabic12h,
  getActiveOrUpcomingOccasions,
  OBLIGATORY_PRAYERS,
  PRAYER_LABELS,
} from './services/prayerService';
import { storage } from './services/storage';
import {
  AppScreen,
  BookmarkItem,
  KhatmaPlan,
  MainTab,
  PrayerTimesData,
  UserSettings,
} from './types/app';

const NAV_TABS: Array<{
  id: MainTab;
  label: string;
  screen: AppScreen;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'الرئيسية', screen: 'home', icon: Home },
  { id: 'quran', label: 'القرآن الكريم', screen: 'quran', icon: BookOpen },
  { id: 'worship', label: 'العبادة', screen: 'worship', icon: Compass },
  { id: 'content', label: 'المحتوى الإسلامي', screen: 'stories', icon: Library },
  { id: 'account', label: 'حسابي', screen: 'account', icon: User },
];

function getActiveTab(screen: AppScreen): MainTab {
  if (screen === 'home' || screen === 'search') return 'home';
  if (screen === 'quran' || screen === 'quran-listen' || screen === 'khatma') return 'quran';
  if (
    screen === 'worship' ||
    screen === 'prayers' ||
    screen === 'qibla' ||
    screen === 'learn-prayer' ||
    screen === 'azkar' ||
    screen === 'tasbeeh' ||
    screen === 'repeat' ||
    screen === 'seasonal'
  ) {
    return 'worship';
  }
  if (screen === 'account' || screen === 'settings' || screen === 'android-download') {
    return 'account';
  }
  return 'content';
}

export default function App() {
  const [settings, setSettings] = useState<UserSettings>(() => storage.getSettings());
  const [notifGateDone, setNotifGateDone] = useState<boolean>(() => isNotificationsGateDone());
  const [dataReady, setDataReady] = useState<boolean>(() => isCoreDataReady());
  const [screen, setScreen] = useState<AppScreen>('home');
  const [listenInitialSurah, setListenInitialSurah] = useState(1);
  const [mushafTargetPage, setMushafTargetPage] = useState<number | undefined>(undefined);
  const [khatma, setKhatma] = useState<KhatmaPlan | null>(() => storage.getKhatma());
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>(() => storage.getBookmarks());
  const [prayerData, setPrayerData] = useState<PrayerTimesData | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const [showNotifNote, setShowNotifNote] = useState(false);
  const [tajweedAlert, setTajweedAlert] = useState(false);
  const [adhanAlert, setAdhanAlert] = useState<{
    prayerName: string;
    prayerTime: string;
    cityName: string;
    isPreview?: boolean;
  } | null>(null);
  const [dhikrAlert, setDhikrAlert] = useState<{
    phrase: string;
    repeats: number;
  } | null>(null);
  const [tourOpen, setTourOpen] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [offlinePromptOpen, setOfflinePromptOpen] = useState<boolean>(
    () => typeof navigator !== 'undefined' && !navigator.onLine
  );
  const [offlineRetryNote, setOfflineRetryNote] = useState('');
  const lastTajweedAlertDateRef = useRef<string>('');
  const lastAdhanKeyRef = useRef<string>('');
  const dhikrCycleIdxRef = useRef(0);
  const transitionLockRef = useRef(false);
  const fadeTimersRef = useRef<number[]>([]);

  useEffect(() => {
    const onOffline = () => {
      setOfflineRetryNote('');
      setOfflinePromptOpen(true);
    };
    const onOnline = () => {
      setOfflinePromptOpen(false);
      setOfflineRetryNote('');
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  // Sync Tailwind v4 `.dark` class with user theme preference
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else if (settings.theme === 'light') {
      root.classList.remove('dark');
    } else {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      root.classList.toggle('dark', prefersDark);
    }
  }, [settings.theme]);

  // 1-second live clock for countdown + daily Tajweed reminder check
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!settings.tajweedReminderEnabled || !settings.tajweedReminderTime) return;
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const currentHm = `${hh}:${mm}`;
    const todayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
    if (currentHm === settings.tajweedReminderTime && lastTajweedAlertDateRef.current !== todayKey) {
      lastTajweedAlertDateRef.current = todayKey;
      setTajweedAlert(true);
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification('موعد درس التجويد اليومي', {
            body: 'حان الآن وقت درس التجويد القصير في تطبيق الدين الإسلامي.',
          });
        } catch {
          // ignore
        }
      }
    }
  }, [now, settings.tajweedReminderEnabled, settings.tajweedReminderTime]);

  // TTS audio is fetched on-demand and cached locally (Cache API + server LRU)
  // to stay comfortably within Free Tier rate limits instead of prefetching on startup.

  // Full-screen Adhan Alert trigger on exact obligatory prayer time (persisted once per prayer per day)
  useEffect(() => {
    if (!settings.onboardingDone || !prayerData) return;
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const currentHm = `${hh}:${mm}`;
    const todayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;

    for (const pKey of OBLIGATORY_PRAYERS) {
      if (settings.prayerModes[pKey] === 'silent') continue;
      const targetHm = (prayerData.timings[pKey] || '').slice(0, 5);
      const triggerKey = `${todayKey}-${pKey}`;
      const storedKey = (() => {
        try {
          return localStorage.getItem('aldeen_last_adhan_key') || '';
        } catch {
          return '';
        }
      })();
      if (targetHm === currentHm && lastAdhanKeyRef.current !== triggerKey && storedKey !== triggerKey) {
        lastAdhanKeyRef.current = triggerKey;
        try {
          localStorage.setItem('aldeen_last_adhan_key', triggerKey);
        } catch {
          // ignore
        }
        const prayerName = PRAYER_LABELS[pKey];
        const prayerTime = formatTimeArabic12h(prayerData.timings[pKey]);
        setAdhanAlert({
          prayerName,
          prayerTime,
          cityName: prayerData.cityName,
          isPreview: false,
        });
        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            const bgImg = getAdhanBackground(settings.adhanBackgroundId).url;
            new Notification(`حان الآن وقت صلاة ${prayerName}`, {
              body: `الله أكبر، الله أكبر · ${prayerTime} بتوقيت ${prayerData.cityName}`,
              icon: APP_ASSETS.appIcon,
              image: bgImg,
            } as NotificationOptions);
          } catch {
            // ignore
          }
        }
        break;
      }
    }
  }, [now, prayerData, settings.onboardingDone, settings.prayerModes, settings.adhanBackgroundId]);

  // Schedule native Android OS background Adhan (AlarmManager + ForegroundService) & sync pinned bars
  useEffect(() => {
    if (!settings.onboardingDone || !prayerData) return;
    const nativeAdhanOk = syncNativeAdhanConfig(prayerData, {
      notificationsEnabled: settings.notificationsEnabled !== false,
      prayerModes: settings.prayerModes,
      adhanVoiceId: settings.adhanVoice,
      announcementEnabled: settings.adhanAnnouncementEnabled !== false,
      vibrationEnabled: settings.vibrationEnabled !== false,
    });
    if (nativeAdhanOk) {
      // Disable legacy Capacitor prayer notifications so they never double-fire
      scheduleNativePrayerNotifications(prayerData, {
        Fajr: 'silent',
        Dhuhr: 'silent',
        Asr: 'silent',
        Maghrib: 'silent',
        Isha: 'silent',
      }, settings.adhanVoice).catch(() => {});
    } else if (settings.notificationsEnabled !== false) {
      scheduleNativePrayerNotifications(prayerData, settings.prayerModes, settings.adhanVoice).catch(() => {});
    }
    const barOk = syncNativePinnedBars({
      prayerData,
      pinnedPrayerBarEnabled: settings.pinnedPrayerBarEnabled !== false,
      pinnedDhikrBarEnabled: Boolean(settings.pinnedDhikrBarEnabled),
      dhikrPhrase:
        (settings.dhikrReminderCustomPhrase || '').trim() ||
        settings.dhikrReminderPhrases?.[0] ||
        'اللهم صلِّ على سيّدنا محمد',
    });
    if (!barOk) {
      syncNativeOngoingPrayerBar(prayerData, settings.pinnedPrayerBarEnabled !== false);
    }
  }, [
    settings.onboardingDone,
    prayerData,
    settings.notificationsEnabled,
    settings.prayerModes,
    settings.adhanVoice,
    settings.adhanAnnouncementEnabled,
    settings.vibrationEnabled,
    settings.pinnedPrayerBarEnabled,
    settings.pinnedDhikrBarEnabled,
    settings.dhikrReminderCustomPhrase,
    settings.dhikrReminderPhrases,
  ]);

  useEffect(() => {
    if (!settings.onboardingDone) return;
    scheduleNativeTajweedNotification(
      Boolean(settings.tajweedReminderEnabled),
      settings.tajweedReminderTime || '18:00'
    ).catch(() => {});
  }, [settings.onboardingDone, settings.tajweedReminderEnabled, settings.tajweedReminderTime]);

  useEffect(() => {
    if (!settings.onboardingDone) return;
    scheduleNativeKhatmaNotification(
      Boolean(khatma?.active && khatma?.reminderEnabled && (settings.khatmaReminderEnabled ?? true)),
      khatma?.reminderTime || '20:00'
    ).catch(() => {});
  }, [settings.onboardingDone, khatma?.active, khatma?.reminderEnabled, khatma?.reminderTime, settings.khatmaReminderEnabled]);

  useEffect(() => {
    if (!settings.onboardingDone) return;
    const pool = [
      ...(settings.dhikrReminderPhrases || []),
      ...(settings.dhikrReminderCustomPhrase?.trim() ? [settings.dhikrReminderCustomPhrase.trim()] : []),
    ].filter(Boolean);
    const nativeDhikrOk = syncNativeDhikrConfig({
      enabled: Boolean(settings.dhikrReminderEnabled),
      intervalMin: Number(settings.dhikrReminderIntervalMin) || 10,
      repeats: Math.max(1, Math.min(10, Number(settings.dhikrReminderRepeats) || 1)),
      phrases: pool,
      startTime: settings.dhikrStartTime || '07:00',
      endTime: settings.dhikrEndTime || '23:00',
      soundEnabled: settings.dhikrSoundEnabled !== false,
      vibrationEnabled: settings.vibrationEnabled !== false,
      preferredVoiceId: settings.dhikrVoiceId,
    });
    if (nativeDhikrOk) {
      // Cancel legacy batch so AlarmManager handles exact persistent reminders without duplicates
      scheduleNativeDhikrNotifications(false, Number(settings.dhikrReminderIntervalMin) || 10, []).catch(() => {});
    } else {
      scheduleNativeDhikrNotifications(
        Boolean(settings.dhikrReminderEnabled),
        Number(settings.dhikrReminderIntervalMin) || 10,
        pool,
        settings.dhikrVoiceId
      ).catch(() => {});
    }
  }, [
    settings.onboardingDone,
    settings.dhikrReminderEnabled,
    settings.dhikrReminderIntervalMin,
    settings.dhikrReminderRepeats,
    settings.dhikrReminderPhrases,
    settings.dhikrReminderCustomPhrase,
    settings.dhikrVoiceId,
    settings.dhikrStartTime,
    settings.dhikrEndTime,
    settings.dhikrSoundEnabled,
    settings.vibrationEnabled,
  ]);

  // Periodic Salawat & Dhikr Voice Reminder scheduler
  const getNextDhikrPhrase = () => {
    const list = [
      ...(settings.dhikrReminderPhrases || []),
      ...(settings.dhikrReminderCustomPhrase?.trim() ? [settings.dhikrReminderCustomPhrase.trim()] : []),
    ].filter(Boolean);
    const pool = list.length > 0 ? list : ['اللهم صلِّ وسلّم على سيّدنا محمد'];
    const idx = dhikrCycleIdxRef.current % pool.length;
    dhikrCycleIdxRef.current = idx + 1;
    return pool[idx];
  };

  useEffect(() => {
    if (!settings.onboardingDone || !settings.dhikrReminderEnabled) return;
    if (adhanAlert) return;
    const intervalMs = Math.max(1, Number(settings.dhikrReminderIntervalMin) || 10) * 60_000;
    const targetKey = 'aldeen_next_dhikr_at';
    const currentMs = now.getTime();

    const parseHm = (hm: string | undefined, fallback: number): number => {
      if (!hm) return fallback;
      const [h, m] = hm.split(':').map(Number);
      if (!Number.isFinite(h) || !Number.isFinite(m)) return fallback;
      return h * 60 + m;
    };
    const isWithinWindow = (): boolean => {
      const startMin = parseHm(settings.dhikrStartTime, 7 * 60);
      const endMin = parseHm(settings.dhikrEndTime, 23 * 60);
      const nowMin = now.getHours() * 60 + now.getMinutes();
      if (startMin === endMin) return true;
      if (startMin < endMin) return nowMin >= startMin && nowMin <= endMin;
      return nowMin >= startMin || nowMin <= endMin; // overnight window
    };

    let nextAt = 0;
    try {
      nextAt = Number(localStorage.getItem(targetKey) || 0);
      if (!nextAt || !Number.isFinite(nextAt)) {
        nextAt = currentMs + intervalMs;
        localStorage.setItem(targetKey, String(nextAt));
        return;
      }
      if (currentMs >= nextAt) {
        // Schedule the next exact firing once before raising the alert
        localStorage.setItem(targetKey, String(currentMs + intervalMs));
        if (!isWithinWindow()) return;
        const phrase = getNextDhikrPhrase();
        const repeats = Math.max(1, Math.min(10, Number(settings.dhikrReminderRepeats) || 1));
        setDhikrAlert({ phrase, repeats });
        if ('Notification' in window && Notification.permission === 'granted') {
          try {
            new Notification('تذكير بالصلاة على النبي ﷺ والذكر', {
              body: phrase,
              silent: settings.dhikrSoundEnabled === false,
            });
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    now,
    settings.onboardingDone,
    settings.dhikrReminderEnabled,
    settings.dhikrReminderIntervalMin,
    settings.dhikrReminderRepeats,
    settings.dhikrReminderPhrases,
    settings.dhikrReminderCustomPhrase,
    settings.dhikrStartTime,
    settings.dhikrEndTime,
    settings.dhikrSoundEnabled,
    adhanAlert,
  ]);

  // Clean up any pending black-fade transition timers on unmount
  useEffect(() => {
    return () => {
      fadeTimersRef.current.forEach((id) => window.clearTimeout(id));
      fadeTimersRef.current = [];
    };
  }, []);

  // Automatically start the real interactive spotlight guide once entering Home after onboarding
  useEffect(() => {
    if (settings.onboardingDone && !settings.tourDone && screen === 'home' && !transitioning) {
      const id = window.setTimeout(() => {
        setTourOpen(true);
      }, 360);
      return () => window.clearTimeout(id);
    }
  }, [settings.onboardingDone, settings.tourDone, screen, transitioning]);

  // Load prayer times (API + offline astronomical fallback)
  useEffect(() => {
    const city = getCityById(settings.cityId);
    const coords = settings.useGps ? settings.gpsCoords : null;
    fetchPrayerTimes(city, coords, settings.daylightSavingAdjust)
      .then(setPrayerData)
      .catch(() => {});
  }, [settings.cityId, settings.useGps, settings.gpsCoords, settings.daylightSavingAdjust]);

  // Auto-detect real Islamic occasions ONLY within 10 days before start through end
  const occasions = useMemo(() => {
    if (!prayerData) return [];
    return getActiveOrUpcomingOccasions(prayerData.hijriMonth, prayerData.hijriDay);
  }, [prayerData]);

  const updateSettings = (patch: Partial<UserSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      storage.saveSettings(next);
      return next;
    });
  };

  const handleSaveKhatma = (plan: KhatmaPlan | null) => {
    setKhatma(plan);
    storage.saveKhatma(plan);
  };

  const handleSaveBookmark = (item: BookmarkItem) => {
    setBookmarks((prev) => {
      const next = [item, ...prev.filter((b) => b.id !== item.id)];
      storage.saveBookmarks(next);
      return next;
    });
  };

  const handleDeleteBookmark = (id: string) => {
    setBookmarks((prev) => {
      const next = prev.filter((b) => b.id !== id);
      storage.saveBookmarks(next);
      return next;
    });
  };

  const navigate = (nextScreen: AppScreen, afterSwitch?: () => void) => {
    setShowNotifNote(false);
    if (nextScreen === screen) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      afterSwitch?.();
      return;
    }
    if (transitionLockRef.current) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setScreen(nextScreen);
      window.scrollTo({ top: 0, behavior: 'auto' });
      afterSwitch?.();
      return;
    }

    transitionLockRef.current = true;
    fadeTimersRef.current.forEach((id) => window.clearTimeout(id));
    fadeTimersRef.current = [];

    // Smooth fade out to black -> switch section -> smooth fade back in
    setTransitioning(true);
    const t1 = window.setTimeout(() => {
      setScreen(nextScreen);
      window.scrollTo({ top: 0, behavior: 'auto' });
      const t2 = window.setTimeout(() => {
        setTransitioning(false);
        transitionLockRef.current = false;
        if (afterSwitch) {
          const t3 = window.setTimeout(afterSwitch, 280);
          fadeTimersRef.current.push(t3);
        }
      }, 50);
      fadeTimersRef.current.push(t2);
    }, 260);
    fadeTimersRef.current.push(t1);
  };

  const openMushafPage = (page: number) => {
    setMushafTargetPage(page);
    navigate('quran');
  };

  const openListen = (surahNumber?: number) => {
    setListenInitialSurah(surahNumber || settings.lastSurahRead || 1);
    navigate('quran-listen');
  };

  // First-time 6-step onboarding flow (no mandatory login!)
  if (!settings.onboardingDone) {
    return (
      <OnboardingFlow
        initialSettings={settings}
        onComplete={(completed) => {
          const nextSettings: UserSettings = {
            ...completed,
            onboardingDone: true,
            tourDone: false,
          };
          storage.saveSettings(nextSettings);
          setSettings(nextSettings);
          setScreen('home');
        }}
      />
    );
  }

  // Mandatory full notifications gate before entering the app
  if (!notifGateDone) {
    return (
      <NotificationsGate
        settings={settings}
        onUpdateSettings={updateSettings}
        onComplete={() => setNotifGateDone(true)}
      />
    );
  }

  // Real pre-entry core data & audio download gate (4 real Adhans + images + Quran pages + AI speech warm-up)
  if (!dataReady) {
    return <DataDownloadGate onComplete={() => setDataReady(true)} />;
  }

  const activeTab = getActiveTab(screen);
  const isHome = screen === 'home';

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#040F1E] text-[#0B1F3A] dark:text-[#F2F5FA] flex flex-col">
      {/* Top Bar — ONLY shown on Home (every opened screen fills 100% of the viewport cleanly with its red X button) */}
      <header
        className={`sticky top-0 z-30 pt-safe bg-[#F4F6FA]/95 dark:bg-[#071A31]/95 backdrop-blur-md border-b border-[#0B2442]/10 dark:border-[#E6C677]/20 ${
          isHome ? 'hidden md:block' : 'hidden'
        }`}
      >
        <div className="max-w-6xl mx-auto h-14 px-4 sm:px-6 flex items-center justify-between gap-4">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => navigate('home')}
            className="flex items-center gap-2.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <div className="w-8 h-8 rounded-lg overflow-hidden border border-[#E6C677]/50">
              <ResilientImage src={APP_ASSETS.appIcon} alt="الدين الإسلامي" className="w-full h-full object-cover" />
            </div>
            <span className="text-lg font-display font-bold text-[#071A31] dark:text-[#F3D992]">
              الدين الإسلامي
            </span>
          </button>

          {/* Zone 2: Desktop concise 5-tab navigation */}
          <nav
            data-tour-id="tour-nav"
            className="hidden md:flex items-center gap-6 text-sm"
            aria-label="التنقل الرئيسي"
          >
            <button
              type="button"
              onClick={() => navigate('home')}
              className={`whitespace-nowrap shrink-0 py-1 cursor-pointer ${
                activeTab === 'home'
                  ? 'text-[#071A31] dark:text-[#F3D992] font-bold border-b-2 border-[#E6C677]'
                  : 'text-[#516278] dark:text-[#9BB0CA] hover:text-[#F3D992]'
              }`}
            >
              الرئيسية
            </button>
            <button
              type="button"
              onClick={() => navigate('quran')}
              className={`whitespace-nowrap shrink-0 py-1 cursor-pointer ${
                activeTab === 'quran'
                  ? 'text-[#071A31] dark:text-[#F3D992] font-bold border-b-2 border-[#E6C677]'
                  : 'text-[#516278] dark:text-[#9BB0CA] hover:text-[#F3D992]'
              }`}
            >
              القرآن الكريم
            </button>
            <button
              type="button"
              onClick={() => navigate('worship')}
              className={`whitespace-nowrap shrink-0 py-1 cursor-pointer ${
                activeTab === 'worship'
                  ? 'text-[#071A31] dark:text-[#F3D992] font-bold border-b-2 border-[#E6C677]'
                  : 'text-[#516278] dark:text-[#9BB0CA] hover:text-[#F3D992]'
              }`}
            >
              العبادة
            </button>
            <button
              type="button"
              onClick={() => navigate('stories')}
              className={`whitespace-nowrap shrink-0 py-1 cursor-pointer ${
                activeTab === 'content'
                  ? 'text-[#071A31] dark:text-[#F3D992] font-bold border-b-2 border-[#E6C677]'
                  : 'text-[#516278] dark:text-[#9BB0CA] hover:text-[#F3D992]'
              }`}
            >
              المحتوى الإسلامي
            </button>
            <button
              type="button"
              onClick={() => navigate('account')}
              className={`whitespace-nowrap shrink-0 py-1 cursor-pointer ${
                activeTab === 'account'
                  ? 'text-[#071A31] dark:text-[#F3D992] font-bold border-b-2 border-[#E6C677]'
                  : 'text-[#516278] dark:text-[#9BB0CA] hover:text-[#F3D992]'
              }`}
            >
              حسابي
            </button>
          </nav>

          {/* Zone 3: Compact global search, notifications, settings, PWA install */}
          <div
            data-tour-id="tour-header-tools"
            className="flex items-center gap-1.5 shrink-0"
          >
            <div className="hidden lg:block">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              onClick={() => navigate('search')}
              aria-label="البحث الشامل"
              title="البحث الشامل"
              className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#071A31] dark:text-[#F3D992] hover:bg-[#E6C677]/15 cursor-pointer"
            >
              <Search className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setShowNotifNote((v) => !v)}
              aria-label="التنبيهات"
              title="التنبيهات"
              className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#071A31] dark:text-[#F3D992] hover:bg-[#E6C677]/15 cursor-pointer"
            >
              <Bell className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => navigate('settings')}
              aria-label="الإعدادات"
              title="الإعدادات"
              className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-[#071A31] dark:text-[#F3D992] hover:bg-[#E6C677]/15 cursor-pointer"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* Lightweight Notifications Popover */}
      {showNotifNote && (
        <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 pt-2">
          <div className="rounded-xl p-4 bg-white dark:bg-[#071A31] border border-[#E6C677]/35 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>
              {settings.notificationsEnabled
                ? `تنبيهات الصلاة مفعّلة للمدينة: ${prayerData?.cityName || 'القاهرة'}.`
                : 'التنبيهات غير مفعّلة حاليًا. يمكنك تفعيلها وضبط كل صلاة من صفحة مواقيت الصلاة.'}
            </span>
            <button
              type="button"
              onClick={() => {
                setShowNotifNote(false);
                navigate('prayers');
              }}
              className="text-[#0B2442] dark:text-[#E6C677] font-semibold underline cursor-pointer"
            >
              إعدادات الأذان
            </button>
          </div>
        </div>
      )}

      {/* Gentle Daily Tajweed Lesson Reminder Banner */}
      {tajweedAlert && (
        <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 pt-2">
          <div className="rounded-2xl p-4 bg-gradient-to-l from-[#071A31] to-[#0B2442] border border-[#F3D992]/60 text-white flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm shadow-md">
            <span className="font-semibold text-[#F3D992]">
              حان الآن موعد درس التجويد اليومي ({settings.tajweedReminderTime}) — جاهز تبدأ؟
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTajweedAlert(false);
                  navigate('tajweed');
                }}
                className="px-4 py-1.5 rounded-lg bg-[#F3D992] text-[#061527] font-bold cursor-pointer"
              >
                افتح درس اليوم
              </button>
              <button
                type="button"
                onClick={() => setTajweedAlert(false)}
                className="px-3 py-1.5 rounded-lg border border-white/25 text-white/85 cursor-pointer"
              >
                لاحقًا
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <main
        className={`flex-1 w-full max-w-6xl mx-auto px-3 sm:px-6 ${
          isHome
            ? 'pt-safe sm:pt-5 pb-28 md:pb-10'
            : screen === 'quran'
            ? 'pt-safe pb-4'
            : 'pt-safe sm:pt-4 pb-8'
        }`}
      >
        {screen === 'home' && (
          <HomeView
            settings={settings}
            prayerData={prayerData}
            now={now}
            khatma={khatma}
            occasions={occasions}
            onNavigate={navigate}
            onToggleNotifications={() => setShowNotifNote((v) => !v)}
          />
        )}

        {screen === 'quran' && (
          <QuranMushafView
            settings={settings}
            onUpdateSettings={updateSettings}
            onOpenListen={openListen}
            onSaveBookmark={handleSaveBookmark}
            onExitToHome={() => navigate('home')}
            khatma={khatma}
            initialPage={mushafTargetPage}
          />
        )}

        {screen === 'quran-listen' && (
          <QuranListenFlow
            settings={settings}
            onUpdateSettings={updateSettings}
            initialSurah={listenInitialSurah}
            onCloseToQuran={() => navigate('quran')}
          />
        )}

        {screen === 'khatma' && (
          <KhatmaView
            khatma={khatma}
            lastMushafPage={settings.lastMushafPage}
            bookmarkPage={settings.mushafBookmarkPage}
            onSaveKhatma={handleSaveKhatma}
            onOpenMushafPage={openMushafPage}
            onBack={() => navigate('home')}
          />
        )}

        {screen === 'offline-hub' && (
          <OfflineHubView
            settings={settings}
            onUpdateSettings={updateSettings}
            onNavigate={navigate}
            onBack={() => navigate('home')}
          />
        )}

        {screen === 'worship' && (
          <WorshipHubView
            prayerData={prayerData}
            now={now}
            occasions={occasions}
            onNavigate={navigate}
            onExit={() => navigate('home')}
          />
        )}

        {screen === 'prayers' && (
          <PrayerTimesView
            prayerData={prayerData}
            settings={settings}
            now={now}
            onUpdateSettings={updateSettings}
            onOpenSettings={() => navigate('settings')}
            onPreviewAdhan={() => {
              const pName = prayerData ? PRAYER_LABELS.Maghrib : 'المغرب';
              const pTime = prayerData ? formatTimeArabic12h(prayerData.timings.Maghrib) : formatTimeArabic12h(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
              setAdhanAlert({
                prayerName: pName,
                prayerTime: pTime,
                cityName: prayerData?.cityName || 'القاهرة',
                isPreview: true,
              });
            }}
            onBack={() => navigate('worship')}
          />
        )}

        {screen === 'qibla' && (
          <QiblaView settings={settings} onBack={() => navigate('worship')} />
        )}

        {screen === 'learn-prayer' && (
          <LearnPrayerView
            prayerData={prayerData}
            now={now}
            onBack={() => navigate('worship')}
          />
        )}

        {screen === 'azkar' && (
          <AzkarView
            onSaveBookmark={handleSaveBookmark}
            onOpenTasbeeh={() => navigate('tasbeeh')}
            onBack={() => navigate('worship')}
          />
        )}

        {screen === 'tasbeeh' && (
          <TasbeehView
            settings={settings}
            onUpdateSettings={updateSettings}
            onOpenReminders={() => navigate('repeat')}
            onBack={() => navigate('home')}
          />
        )}

        {screen === 'repeat' && (
          <RepeatReminderView
            settings={settings}
            onUpdateSettings={updateSettings}
            onPreviewNow={(phrase, repeats) => setDhikrAlert({ phrase, repeats })}
            onBack={() => navigate('home')}
          />
        )}

        {screen === 'seasonal' && (
          <SeasonalOccasionsView
            occasions={occasions}
            prayerData={prayerData}
            onBack={() => navigate('home')}
            onOpenKhatma={() => navigate('khatma')}
          />
        )}

        {screen === 'hadith' && (
          <HadithView
            onSaveBookmark={handleSaveBookmark}
            onBack={() => navigate('home')}
          />
        )}

        {screen === 'stories' && (
          <div className="space-y-6">
            <ContentHubView
              onExit={() => navigate('home')}
              onNavigate={(s) => {
                if (s === 'stories') {
                  const el = document.getElementById('stories-list-section');
                  el?.scrollIntoView({ behavior: 'smooth' });
                } else {
                  navigate(s);
                }
              }}
            />
            <div id="stories-list-section">
              <StoriesView
                settings={settings}
                onOpenMushafPage={openMushafPage}
                onBack={() => navigate('home')}
              />
            </div>
          </div>
        )}

        {screen === 'encyclopedia' && (
          <EncyclopediaView onBack={() => navigate('stories')} />
        )}

        {screen === 'tajweed' && (
          <TajweedView
            settings={settings}
            onUpdateSettings={updateSettings}
            onBack={() => navigate('stories')}
          />
        )}

        {screen === 'memorize' && (
          <MemorizeView settings={settings} onBack={() => navigate('stories')} />
        )}

        {screen === 'radio' && (
          <RadioView onBack={() => navigate('home')} />
        )}

        {screen === 'sheikh' && (
          <SheikhChatView
            settings={settings}
            onUpdateSettings={updateSettings}
            onBack={() => navigate('home')}
          />
        )}

        {screen === 'search' && (
          <GlobalSearchView
            onNavigate={navigate}
            onOpenMushafPage={openMushafPage}
            onBack={() => navigate('home')}
          />
        )}

        {screen === 'account' && (
          <AccountView
            settings={settings}
            khatma={khatma}
            bookmarks={bookmarks}
            onDeleteBookmark={handleDeleteBookmark}
            onNavigate={navigate}
            onOpenMushafPage={openMushafPage}
            onExit={() => navigate('home')}
          />
        )}

        {screen === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={updateSettings}
            onReplayOnboarding={() => {
              setTourOpen(false);
              updateSettings({ onboardingDone: false, tourDone: false });
            }}
            onReplayTour={() => {
              navigate('home', () => setTourOpen(true));
            }}
            onPreviewDhikrReminder={() => {
              const phrase = getNextDhikrPhrase();
              const repeats = Math.max(1, Math.min(10, Number(settings.dhikrReminderRepeats) || 3));
              setDhikrAlert({ phrase, repeats });
            }}
            onBack={() => navigate('account')}
            onOpenAndroid={() => navigate('android-download')}
          />
        )}

        {screen === 'android-download' && (
          <AndroidDownloadView onBack={() => navigate('account')} />
        )}
      </main>

      {/* Mobile Fixed 5-Tab Bottom Navigation Bar — Deep Midnight Navy + Champagne Gold matching reference */}
      {isHome && (
      <nav
        data-tour-id="tour-nav"
        aria-label="شريط التنقل السفلي"
        className="md:hidden fixed bottom-0 left-0 right-0 z-50 pointer-events-auto select-none min-h-16 h-auto pt-1.5 pb-safe bg-[#071A31]/98 backdrop-blur-md border-t border-[#E6C677]/28 grid grid-cols-5 items-center shadow-[0_-8px_28px_rgba(0,0,0,0.5)]"
      >
        {NAV_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigate(tab.screen)}
              className={`relative min-h-[46px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                isActive
                  ? 'text-[#F3D992] font-bold'
                  : 'text-[#8FA4C0] hover:text-white'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1.5 h-[2.5px] w-9 rounded-full bg-gradient-to-l from-[#F3D992] to-[#C8A24D]"
                />
              )}
              <Icon className="w-5 h-5" />
              <span className="text-[10px] leading-tight truncate max-w-full px-0.5">
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
      )}

      <OfflineBanner />

      {/* Live interactive spotlight walkthrough with pointing arrows */}
      <InteractiveGuide
        open={tourOpen}
        onClose={() => {
          setTourOpen(false);
          updateSettings({ tourDone: true });
        }}
      />

      {/* Full-screen mandatory Adhan overlay featuring real Muezzin audio & chosen background photo */}
      <AdhanOverlay
        open={Boolean(adhanAlert)}
        prayerName={adhanAlert?.prayerName || 'الصلاة'}
        prayerTime={adhanAlert?.prayerTime || ''}
        cityName={adhanAlert?.cityName || 'القاهرة'}
        adhanVoiceId={settings.adhanVoice}
        adhanBackgroundId={settings.adhanBackgroundId}
        vibrationEnabled={settings.vibrationEnabled !== false}
        isPreview={adhanAlert?.isPreview}
        onDismiss={() => setAdhanAlert(null)}
      />

      {/* Floating luxury Salawat & Dhikr periodic voice reminder (REAL human MP3) */}
      <DhikrReminderBanner
        open={Boolean(dhikrAlert) && !adhanAlert}
        phrase={dhikrAlert?.phrase || ''}
        repeats={dhikrAlert?.repeats || 1}
        dhikrVoiceId={settings.dhikrVoiceId}
        soundEnabled={settings.dhikrSoundEnabled !== false}
        vibrationEnabled={settings.vibrationEnabled !== false}
        onClose={() => setDhikrAlert(null)}
      />

      {/* Smart Offline Entry Choice Modal */}
      {offlinePromptOpen && screen !== 'offline-hub' && (() => {
        const savedDownloads = storage.getDownloads();
        const savedBytes = savedDownloads.reduce((s, d) => s + (d.sizeBytes || 0), 0);
        const savedMbLabel =
          savedBytes >= 1024 * 1024 * 1024
            ? `${(savedBytes / (1024 * 1024 * 1024)).toFixed(2)} ج.ب`
            : `${(savedBytes / (1024 * 1024)).toFixed(1)} م.ب`;
        return (
          <div
            role="dialog"
            aria-modal="true"
            dir="rtl"
            className="fixed inset-0 z-[115] bg-black/70 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <div className="w-full max-w-sm rounded-3xl bg-[#061527] border-2 border-[#E6C677]/70 text-white p-6 space-y-4 text-center shadow-2xl">
              <div className="w-14 h-14 rounded-2xl bg-[#F3D992]/15 text-[#F3D992] border border-[#F3D992]/40 flex items-center justify-center mx-auto">
                <WifiOff className="w-7 h-7" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-xl font-display font-bold text-[#F3D992]">
                  لا يوجد اتصال بالإنترنت
                </h2>
                <p className="text-xs text-white/85 leading-6">
                  هل تحب ندخلك إلى صفحة «بدون نت» (التي تحتوي فقط على الأقسام والتلاوات المحفوظة)، أم تعيد المحاولة بعد فتح الإنترنت؟
                </p>
              </div>
              {offlineRetryNote && (
                <p className="text-[11px] text-amber-200 bg-amber-900/40 rounded-xl px-3 py-2 border border-amber-400/35">
                  {offlineRetryNote}
                </p>
              )}
              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setOfflinePromptOpen(false);
                    navigate('offline-hub');
                  }}
                  className="w-full min-h-[48px] rounded-2xl bg-gradient-to-l from-[#F3D992] to-[#E6C677] text-[#061527] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <WifiOff className="w-4 h-4" />
                  <span>الدخول إلى صفحة بدون نت</span>
                </button>
                {savedBytes > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setOfflinePromptOpen(false);
                      navigate('offline-hub');
                    }}
                    className="w-full min-h-[46px] rounded-2xl bg-[#0E2D52] border border-[#E6C677]/55 text-[#F3D992] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <HardDrive className="w-4 h-4" />
                    <span>استخدام البيانات المحفوظة ({savedMbLabel})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (navigator.onLine) {
                      setOfflinePromptOpen(false);
                      setOfflineRetryNote('');
                    } else {
                      setOfflineRetryNote('ما زال الإنترنت غير متصل — شغّل الواي فاي أو البيانات ثم أعد المحاولة.');
                    }
                  }}
                  className="w-full min-h-[44px] rounded-2xl border border-white/25 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer hover:bg-white/10"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>إعادة المحاولة (فتح النت)</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Smooth black fade transition overlay between sections */}
      <div
        aria-hidden="true"
        className={`fixed inset-0 z-[100] bg-black pointer-events-none transition-opacity duration-250 ease-in-out ${
          transitioning ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </div>
  );
}
