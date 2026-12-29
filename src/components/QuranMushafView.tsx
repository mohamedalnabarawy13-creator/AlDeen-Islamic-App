import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Headphones,
  Info,
  Loader2,
  Menu,
  Mic2,
  Minus,
  Play,
  Plus,
  Repeat,
  Search,
  Share2,
  Square,
  Type,
  X,
} from 'lucide-react';
import { getSurahMeta, RECITERS, SURAHS } from '../data/quranMeta';
import { apiUrl, safeParseJson } from '../services/api';
import {
  fetchAyahTafsirAndTranslation,
  fetchMushafPage,
  getAyahReciterInfo,
  getKhatmaRangeForDay,
  getSingleAyahAudioUrl,
  MushafAyah,
  MushafPageData,
  searchQuranVerses,
} from '../services/quranService';
import { storage } from '../services/storage';
import {
  BookmarkItem,
  KhatmaPlan,
  MushafFontFamily,
  MushafTheme,
  UserSettings,
} from '../types/app';

interface QuranMushafViewProps {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onOpenListen: (surahNumber?: number) => void;
  onSaveBookmark: (item: BookmarkItem) => void;
  onExitToHome?: () => void;
  khatma: KhatmaPlan | null;
  initialPage?: number;
}

interface AboutSurahData {
  namingReason: string;
  contextOfRevelation: string;
  mainTopics: string[];
  confirmedReasons: string;
  disputedReports: string;
  storiesInSurah: string[];
  keyRulingsAndMeanings: string[];
  lessonsLearned: string[];
}

type DrawerTab = 'surah' | 'font' | 'reciter';

const FONT_OPTIONS: Array<{ id: MushafFontFamily; label: string; sample: string; cls: string }> = [
  { id: 'amiri-quran', label: 'خط المصحف العثماني', sample: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', cls: 'mushaf-font-amiri-quran' },
  { id: 'amiri', label: 'خط النسخ الأصيل (Amiri)', sample: 'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ', cls: 'mushaf-font-amiri' },
  { id: 'scheherazade', label: 'خط نسخ مريح (شهرزاد)', sample: 'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ', cls: 'mushaf-font-scheherazade' },
  { id: 'noto-naskh', label: 'خط نسخ واضح وبسيط', sample: 'بِسْمِ اللَّهِ الرَّحْمَنِ الرَّحِيمِ', cls: 'mushaf-font-noto-naskh' },
];

export function QuranMushafView({
  settings,
  onUpdateSettings,
  onOpenListen,
  onSaveBookmark,
  onExitToHome,
  khatma,
  initialPage,
}: QuranMushafViewProps) {
  const [page, setPage] = useState(initialPage || settings.lastMushafPage || 1);
  const [pageData, setPageData] = useState<MushafPageData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Unified right-side 3-line Menu Drawer (≡)
  const [menuOpen, setMenuOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('surah');
  const [indexQuery, setIndexQuery] = useState('');
  const [jumpPageInput, setJumpPageInput] = useState(String(initialPage || settings.lastMushafPage || 1));

  // Search modal
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<
    Array<{ surahNumber: number; surahName: string; numberInSurah: number; globalNumber: number; text: string }>
  >([]);
  const [searching, setSearching] = useState(false);

  // Selected ayah action sheet
  const [selectedAyah, setSelectedAyah] = useState<MushafAyah | null>(null);
  const [tafsir, setTafsir] = useState('');
  const [translation, setTranslation] = useState('');
  const [loadingTafsir, setLoadingTafsir] = useState(false);
  const [repeatAyah, setRepeatAyah] = useState(false);
  const [playingAyahNum, setPlayingAyahNum] = useState<number | null>(null);
  const [copiedMsg, setCopiedMsg] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // About Surah modal
  const [aboutOpen, setAboutOpen] = useState(false);
  const [aboutLoading, setAboutLoading] = useState(false);
  const [aboutData, setAboutData] = useState<AboutSurahData | null>(null);
  const [aboutError, setAboutError] = useState('');

  // Touch swipe tracking & smooth black-fade page turn
  const touchStartX = useRef<number | null>(null);
  const [pageFading, setPageFading] = useState(false);
  const turnLockRef = useRef(false);
  const turnTimersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      turnTimersRef.current.forEach((id) => window.clearTimeout(id));
      turnTimersRef.current = [];
    };
  }, []);

  const turnToPage = (targetRaw: number) => {
    const target = Math.max(1, Math.min(604, targetRaw));
    if (target === page || turnLockRef.current) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setPage(target);
      return;
    }

    turnLockRef.current = true;
    turnTimersRef.current.forEach((id) => window.clearTimeout(id));
    turnTimersRef.current = [];

    // Smoothly close page to black -> switch to next/prev page -> smoothly open on new page
    setPageFading(true);
    const t1 = window.setTimeout(() => {
      setPage(target);
      const t2 = window.setTimeout(() => {
        setPageFading(false);
        turnLockRef.current = false;
      }, 90);
      turnTimersRef.current.push(t2);
    }, 260);
    turnTimersRef.current.push(t1);
  };

  useEffect(() => {
    if (initialPage && initialPage >= 1 && initialPage <= 604) {
      setPage(initialPage);
      setJumpPageInput(String(initialPage));
    }
  }, [initialPage]);

  useEffect(() => {
    setJumpPageInput(String(page));
  }, [page]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetchMushafPage(page)
      .then((data) => {
        if (!active) return;
        setPageData(data);
        onUpdateSettings({
          lastMushafPage: page,
          lastSurahRead: data.ayahs[0]?.surahNumber || 1,
        });
        const hist = storage.getReadingHistory();
        const surah = data.ayahs[0]?.surahNumber || 1;
        if (!hist.length || hist[0].page !== page) {
          storage.saveReadingHistory([
            { surah, page, date: new Date().toISOString() },
            ...hist.filter((h) => h.page !== page),
          ]);
        }
        // Silently prefetch neighbor pages so turning feels instant
        if (page < 604) fetchMushafPage(page + 1).catch(() => {});
        if (page > 1) fetchMushafPage(page - 1).catch(() => {});
      })
      .catch((e) => {
        if (!active) return;
        setError(e instanceof Error ? e.message : 'تعذر تحميل صفحة المصحف.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showSearch || menuOpen || selectedAyah || aboutOpen) return;
      if (e.key === 'ArrowLeft') turnToPage(page + 1);
      if (e.key === 'ArrowRight') turnToPage(page - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [page, showSearch, menuOpen, selectedAyah, aboutOpen]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const currentSurahNum = pageData?.ayahs[0]?.surahNumber || settings.lastSurahRead || 1;
  const currentSurah = getSurahMeta(currentSurahNum);
  const selectedReciter = RECITERS.find((r) => r.id === settings.defaultReciterId) || RECITERS[0];
  const ayahReciterInfo = getAyahReciterInfo(settings.defaultReciterId);
  const activeFontClass =
    FONT_OPTIONS.find((f) => f.id === settings.mushafFontFamily)?.cls || 'mushaf-font-amiri-quran';

  const khatmaRange =
    khatma && khatma.active ? getKhatmaRangeForDay(khatma.currentDay, khatma.totalDays) : null;

  const openMenu = (tab: DrawerTab = 'surah') => {
    setDrawerTab(tab);
    setMenuOpen(true);
  };

  const openAyahSheet = async (ayah: MushafAyah) => {
    setSelectedAyah(ayah);
    setTafsir('');
    setTranslation('');
    setLoadingTafsir(true);
    setCopiedMsg('');
    try {
      const res = await fetchAyahTafsirAndTranslation(ayah.number);
      setTafsir(res.tafsir);
      setTranslation(res.translation);
    } finally {
      setLoadingTafsir(false);
    }
  };

  const togglePlayAyah = (ayah: MushafAyah) => {
    if (playingAyahNum === ayah.number) {
      audioRef.current?.pause();
      setPlayingAyahNum(null);
      return;
    }
    audioRef.current?.pause();
    const audio = new Audio(getSingleAyahAudioUrl(ayah.number, settings.defaultReciterId));
    audio.loop = repeatAyah;
    audioRef.current = audio;
    audio.onended = () => {
      if (!repeatAyah) setPlayingAyahNum(null);
    };
    audio.onerror = () => setPlayingAyahNum(null);
    audio
      .play()
      .then(() => setPlayingAyahNum(ayah.number))
      .catch(() => setPlayingAyahNum(null));
  };

  const handleAboutSurah = async () => {
    setMenuOpen(false);
    setAboutOpen(true);
    setAboutData(null);
    setAboutError('');
    if (!navigator.onLine) {
      setAboutError('ميزة «عن السورة» التفصيلية تحتاج اتصالًا بالإنترنت.');
      return;
    }
    setAboutLoading(true);
    try {
      const res = await fetch(apiUrl('/api/quran/about-surah'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          surahNumber: currentSurah.number,
          surahName: currentSurah.name,
          revelationType: currentSurah.revelationType,
          ayahCount: currentSurah.ayahCount,
        }),
      });
      const json = await safeParseJson<AboutSurahData & { error?: string }>(res);
      if (!res.ok) throw new Error(json.error || 'تعذر جلب معلومات السورة.');
      setAboutData(json);
    } catch (e) {
      setAboutError(e instanceof Error ? e.message : 'حدث خطأ أثناء التحميل.');
    } finally {
      setAboutLoading(false);
    }
  };

  const handleSearchQuran = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    setSearching(true);
    try {
      const matches = await searchQuranVerses(searchQuery);
      setSearchResults(matches);
    } finally {
      setSearching(false);
    }
  };

  const mushafThemeClass =
    settings.mushafTheme === 'night'
      ? 'mushaf-night border-[#E6C677]/30'
      : settings.mushafTheme === 'light'
      ? 'mushaf-light border-[#0B2442]/15'
      : 'mushaf-paper border-[#E6C677]/45';

  // Group ayahs by surah on the current page
  const surahGroups: Array<{ surahNumber: number; surahName: string; ayahs: MushafAyah[] }> = [];
  if (pageData) {
    for (const a of pageData.ayahs) {
      const last = surahGroups[surahGroups.length - 1];
      if (!last || last.surahNumber !== a.surahNumber) {
        surahGroups.push({ surahNumber: a.surahNumber, surahName: a.surahName, ayahs: [a] });
      } else {
        last.ayahs.push(a);
      }
    }
  }

  return (
    <div className="space-y-2.5 pb-4">
      {/* Ultra-Minimal Single Top Bar: Top-Right 3-line Menu (≡), Quiet Center Title, Quick Icons */}
      <div className="flex items-center justify-between gap-2 h-11 px-1">
        {/* Top-Right (RTL start): 3-Line Menu Button controlling Surah, Font, Size, Theme, Reciter */}
        <button
          type="button"
          onClick={() => openMenu('surah')}
          aria-label="قائمة المصحف (السور والخط والقارئ)"
          title="القائمة: السور · الخط · القارئ"
          className="min-h-[42px] min-w-[42px] rounded-xl bg-[#0B2442] text-[#F3D992] hover:bg-[#061527] flex items-center justify-center cursor-pointer transition-colors shrink-0"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Quiet Single-Line Metadata */}
        <button
          type="button"
          onClick={() => openMenu('surah')}
          className="flex-1 min-w-0 text-center cursor-pointer px-2 py-1 rounded-lg hover:bg-[#0B2442]/5 dark:hover:bg-white/5 transition-colors"
        >
          <span className="text-sm sm:text-base font-display font-bold text-[#0B2442] dark:text-[#E6C677]">
            سورة {currentSurah.name}
          </span>
          <span className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] mx-1.5">·</span>
          <span className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] tabular-nums">
            ص {page} · ج {pageData?.juz || currentSurah.startJuz}
          </span>
        </button>

        {/* Minimal Quick Action Icons on Left (RTL end) */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              const isMarkedHere = settings.mushafBookmarkPage === page;
              onUpdateSettings({ mushafBookmarkPage: isMarkedHere ? undefined : page });
            }}
            aria-label={settings.mushafBookmarkPage === page ? 'إزالة علامة الوقوف' : 'وضع علامة الوقوف هنا'}
            title={settings.mushafBookmarkPage === page ? 'علامة الوقوف محفوظة هنا' : 'وضع علامة الوقوف على هذه الصفحة'}
            className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
              settings.mushafBookmarkPage === page
                ? 'bg-[#E6C677] border-[#E6C677] text-[#061527] shadow-sm'
                : 'border-[#0B2442]/15 dark:border-white/15 text-[#0B2442] dark:text-[#E6C677] hover:bg-[#0B2442]/5'
            }`}
          >
            <Bookmark className={`w-4 h-4 ${settings.mushafBookmarkPage === page ? 'fill-current' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => onOpenListen(currentSurah.number)}
            aria-label="الاستماع للقرآن كاملًا"
            title="الاستماع بالمقامات"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-[#0B2442]/15 dark:border-white/15 flex items-center justify-center text-[#0B2442] dark:text-[#E6C677] hover:bg-[#0B2442]/5 cursor-pointer"
          >
            <Headphones className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowSearch(true)}
            aria-label="البحث في القرآن الكريم"
            title="بحث في القرآن"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-[#0B2442]/15 dark:border-white/15 flex items-center justify-center text-[#0B2442] dark:text-[#E6C677] hover:bg-[#0B2442]/5 cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
          {onExitToHome && (
            <button
              type="button"
              onClick={() => {
                audioRef.current?.pause();
                onExitToHome();
              }}
              aria-label="إغلاق المصحف والعودة للرئيسية"
              title="خروج"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-white flex items-center justify-center shadow-sm cursor-pointer transition-all"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Persistent Visible Bookmark Ribbon across ALL pages */}
      {settings.mushafBookmarkPage && (
        <div
          className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold flex items-center justify-between gap-2 ${
            settings.mushafBookmarkPage === page
              ? 'bg-[#E6C677] text-[#061527]'
              : 'bg-[#EDF1F7] dark:bg-[#0E2847] text-[#0B2442] dark:text-[#F3D992] border border-[#E6C677]/45'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Bookmark className="w-3.5 h-3.5 fill-current shrink-0" />
            {settings.mushafBookmarkPage === page
              ? `علامة الوقوف موضوعة هنا (صفحة ${page})`
              : `علامة الوقوف محفوظة عند صفحة ${settings.mushafBookmarkPage}`}
          </span>
          {settings.mushafBookmarkPage !== page && (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => turnToPage(settings.mushafBookmarkPage!)}
                className="underline font-bold cursor-pointer"
              >
                انتقال إليها
              </button>
              <button
                type="button"
                onClick={() => onUpdateSettings({ mushafBookmarkPage: page })}
                className="px-2 py-0.5 rounded-lg bg-[#0B2442] text-[#F3D992] cursor-pointer"
              >
                نقلها هنا
              </button>
            </div>
          )}
        </div>
      )}

      {/* Khatma Start / End Marker */}
      {khatmaRange && page === khatmaRange.startPage && (
        <div className="rounded-xl px-4 py-2 bg-[#0B2442] text-white text-xs font-medium flex items-center justify-between">
          <span>بداية ورد اليوم {khatma?.currentDay}</span>
          <span className="tabular-nums text-[#E6C677]">
            ص {khatmaRange.startPage} إلى {khatmaRange.endPage}
          </span>
        </div>
      )}
      {khatmaRange && page === khatmaRange.endPage && (
        <div className="rounded-xl px-4 py-2 bg-[#8A6721] text-white text-xs font-medium flex items-center justify-between">
          <span>نهاية ورد اليوم {khatma?.currentDay}</span>
          <span>أحسنت وبارك الله فيك</span>
        </div>
      )}

      {/* Full, Spacious Mushaf Reading Surface with smooth black-fade page turn */}
      <div
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchStartX.current;
          touchStartX.current = null;
          if (dx > 60) turnToPage(page + 1);
          if (dx < -60) turnToPage(page - 1);
        }}
        className={`relative overflow-hidden rounded-2xl border-2 px-4 py-5 sm:px-8 sm:py-7 lg:px-12 lg:py-9 min-h-[68vh] sm:min-h-[72vh] max-w-4xl mx-auto transition-colors flex flex-col justify-between shadow-sm ${mushafThemeClass}`}
      >
        {/* Black Fade Curtain for smooth page turn */}
        <div
          aria-hidden="true"
          className={`absolute inset-0 z-20 bg-black pointer-events-none transition-opacity duration-250 ease-in-out ${
            pageFading ? 'opacity-100' : 'opacity-0'
          }`}
        />
        {loading && !pageData ? (
          <div className="flex-1 flex flex-col items-center justify-center py-28 gap-3 text-sm opacity-75">
            <Loader2 className="w-7 h-7 animate-spin text-[#E6C677]" />
            <span>جارٍ تحميل الصفحة {page} من المصحف المعتمد...</span>
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-20 gap-4">
            <p className="text-sm text-amber-700 dark:text-amber-400">{error}</p>
            <button
              type="button"
              onClick={() => setPage((p) => p)}
              className="px-4 py-2 rounded-xl bg-[#0B2442] text-white text-sm cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {surahGroups.map((group, gIdx) => {
              const showBasmalah =
                group.ayahs[0]?.numberInSurah === 1 &&
                group.surahNumber !== 1 &&
                group.surahNumber !== 9;
              return (
                <div key={`${group.surahNumber}-${group.ayahs[0].number}-${gIdx}`} className="space-y-4">
                  {group.ayahs[0]?.numberInSurah === 1 && (
                    <div className="text-center py-2.5 px-4 rounded-xl border border-[#E6C677]/55 bg-[#E6C677]/12">
                      <h2 className="text-xl sm:text-2xl font-display font-bold">
                        {group.surahName}
                      </h2>
                    </div>
                  )}
                  {showBasmalah && (
                    <p
                      className={`text-center opacity-90 ${activeFontClass}`}
                      style={{ fontSize: `${Math.max(20, settings.mushafFontSize - 2)}px` }}
                    >
                      بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                    </p>
                  )}
                  <div
                    className={`text-justify ${activeFontClass}`}
                    style={{ fontSize: `${settings.mushafFontSize}px` }}
                  >
                    {group.ayahs.map((ayah, aIdx) => {
                      const cleanText =
                        showBasmalah && ayah.numberInSurah === 1
                          ? ayah.text.replace(/^بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ\s*/, '')
                          : ayah.text;
                      const active = selectedAyah?.number === ayah.number;
                      return (
                        <span
                          key={`${ayah.number}-${aIdx}`}
                          role="button"
                          tabIndex={0}
                          onClick={() => openAyahSheet(ayah)}
                          onKeyDown={(e) => e.key === 'Enter' && openAyahSheet(ayah)}
                          className={`inline cursor-pointer rounded px-0.5 transition-colors hover:bg-[#E6C677]/20 ${
                            active ? 'bg-[#E6C677]/30' : ''
                          }`}
                        >
                          {cleanText}{' '}
                          <span
                            className="inline-flex items-center justify-center text-[#9E7B34] dark:text-[#E6C677] text-[0.72em] px-1 select-none"
                            aria-label={`آية ${ayah.numberInSurah}`}
                          >
                            ﴿{ayah.numberInSurah}﴾
                          </span>{' '}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Quiet Bottom Page Number inside Mushaf Frame */}
        <div className="pt-4 mt-6 border-t border-current/10 flex items-center justify-between text-[11px] opacity-65">
          <span>{currentSurah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'}</span>
          <span className="tabular-nums">صفحة {page} من 604</span>
          <span>{pageData?.source === 'cache' ? 'محفوظة' : 'AlQuran Cloud'}</span>
        </div>
      </div>

      {/* Slim Bottom Pagination Controls */}
      <div className="max-w-4xl mx-auto flex items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => turnToPage(page - 1)}
          disabled={page <= 1}
          className="min-h-[42px] px-4 rounded-xl border border-[#0B2442]/20 dark:border-white/20 flex items-center gap-1.5 text-sm font-medium disabled:opacity-40 cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
          <span>السابقة</span>
        </button>

        <span className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
          اضغط على أي آية للتفسير والاستماع · أو القائمة (≡) أعلى اليمين
        </span>

        <button
          type="button"
          onClick={() => turnToPage(page + 1)}
          disabled={page >= 604}
          className="min-h-[42px] px-4 rounded-xl bg-[#0B2442] text-white flex items-center gap-1.5 text-sm font-medium disabled:opacity-40 cursor-pointer"
        >
          <span>التالية</span>
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Unified Slide-Over Mushaf Menu Drawer (≡) from Right Edge */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-[70] flex justify-start bg-black/55 backdrop-blur-[2px]"
          onClick={() => setMenuOpen(false)}
        >
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="قائمة خيارات المصحف"
            onClick={(e) => e.stopPropagation()}
            className="w-[88vw] max-w-sm h-full bg-[#F4F6FA] dark:bg-[#0B1B15] text-[#0B1F3A] dark:text-[#ECF2EF] border-l border-[#E6C677]/35 flex flex-col shadow-2xl"
          >
            {/* Drawer Header */}
            <div className="px-4 py-3.5 bg-[#071A31] text-white flex items-center justify-between border-b border-[#E6C677]/35">
              <div>
                <h3 className="text-base font-display font-bold text-[#F3D992]">
                  خيارات المصحف الشريف
                </h3>
                <p className="text-[11px] text-white/75">
                  اختر السورة، الخط، الحجم، اللون، والقارئ
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="إغلاق القائمة"
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 3 Clear Segmented Tabs: السور · الخط · القارئ */}
            <div className="grid grid-cols-3 gap-1 p-2 border-b border-[#0B2442]/10 dark:border-white/10 bg-white/70 dark:bg-[#071A31]">
              {(
                [
                  ['surah', 'السور', BookOpen],
                  ['font', 'الخط والحجم', Type],
                  ['reciter', 'القارئ', Mic2],
                ] as Array<[DrawerTab, string, React.ComponentType<{ className?: string }>]>
              ).map(([tabId, label, Icon]) => {
                const active = drawerTab === tabId;
                return (
                  <button
                    key={tabId}
                    type="button"
                    onClick={() => setDrawerTab(tabId)}
                    className={`min-h-[40px] rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0B2442] text-[#F3D992]'
                        : 'text-[#4A5E56] dark:text-[#9CB0A7] hover:bg-[#0B2442]/8'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto">
              {/* TAB 1: Surahs & Quick Page Jump */}
              {drawerTab === 'surah' && (
                <div className="flex flex-col h-full">
                  <div className="p-3 space-y-2.5 border-b border-[#0B2442]/10 dark:border-white/10">
                    <input
                      type="text"
                      value={indexQuery}
                      onChange={(e) => setIndexQuery(e.target.value)}
                      placeholder="ابحث باسم السورة أو رقمها..."
                      className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] px-3.5 py-2 text-sm"
                    />
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const num = Number(jumpPageInput);
                        if (num >= 1 && num <= 604) {
                          setMenuOpen(false);
                          turnToPage(num);
                        }
                      }}
                      className="flex items-center gap-2"
                    >
                      <span className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] whitespace-nowrap">
                        الانتقال لصفحة:
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={604}
                        value={jumpPageInput}
                        onChange={(e) => setJumpPageInput(e.target.value)}
                        className="w-20 rounded-lg border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] px-2 py-1.5 text-center text-sm tabular-nums"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 rounded-lg bg-[#0B2442] text-white text-xs cursor-pointer"
                      >
                        اذهب
                      </button>
                    </form>
                  </div>

                  <div className="divide-y divide-[#0B2442]/8 dark:divide-white/8">
                    {SURAHS.filter(
                      (s) => s.name.includes(indexQuery) || String(s.number).includes(indexQuery)
                    ).map((s) => {
                      const active = s.number === currentSurah.number;
                      return (
                        <button
                          key={s.number}
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            turnToPage(s.startPage);
                          }}
                          className={`w-full px-4 py-3 flex items-center justify-between text-right cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#0B2442]/10 dark:bg-[#E6C677]/15'
                              : 'hover:bg-[#0B2442]/5 dark:hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <span className="w-8 h-8 rounded-lg bg-[#0B2442]/10 dark:bg-[#E6C677]/20 text-[#0B2442] dark:text-[#E6C677] flex items-center justify-center text-xs font-semibold tabular-nums">
                              {s.number}
                            </span>
                            <div>
                              <p className="text-sm font-semibold">سورة {s.name}</p>
                              <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
                                {s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} · {s.ayahCount} آية · ج {s.startJuz}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] tabular-nums">
                            ص {s.startPage}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* TAB 2: Font Family, Size & Page Theme */}
              {drawerTab === 'font' && (
                <div className="p-4 space-y-5">
                  <div className="space-y-2.5">
                    <h4 className="text-xs font-bold text-[#0B2442] dark:text-[#E6C677]">
                      نوع خط المصحف
                    </h4>
                    <div className="space-y-2">
                      {FONT_OPTIONS.map((opt) => {
                        const active = settings.mushafFontFamily === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onUpdateSettings({ mushafFontFamily: opt.id })}
                            className={`w-full p-3 rounded-xl border text-right space-y-1 cursor-pointer transition-colors ${
                              active
                                ? 'border-[#0B2442] dark:border-[#E6C677] bg-[#0B2442]/8 dark:bg-[#E6C677]/15'
                                : 'border-[#0B2442]/15 dark:border-white/15 bg-white dark:bg-[#071A31]'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-semibold">{opt.label}</span>
                              {active && <Check className="w-4 h-4 text-[#0B2442] dark:text-[#E6C677]" />}
                            </div>
                            <p className={`text-lg leading-loose ${opt.cls}`}>{opt.sample}</p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-[#0B2442] dark:text-[#E6C677]">
                        حجم الخط
                      </h4>
                      <span className="text-xs tabular-nums font-semibold">
                        {settings.mushafFontSize}px
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ mushafFontSize: Math.max(20, settings.mushafFontSize - 2) })
                        }
                        aria-label="تصغير الخط"
                        className="w-10 h-10 rounded-xl border border-[#0B2442]/20 dark:border-white/20 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </button>
                      <input
                        type="range"
                        min={20}
                        max={38}
                        value={settings.mushafFontSize}
                        onChange={(e) => onUpdateSettings({ mushafFontSize: Number(e.target.value) })}
                        className="flex-1 accent-[#0B2442]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ mushafFontSize: Math.min(38, settings.mushafFontSize + 2) })
                        }
                        aria-label="تكبير الخط"
                        className="w-10 h-10 rounded-xl border border-[#0B2442]/20 dark:border-white/20 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-[#0B2442] dark:text-[#E6C677]">
                      لون صفحة المصحف
                    </h4>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          ['paper', 'ورقي دافئ', 'bg-[#F7F1E1] text-[#1F1A11]'],
                          ['light', 'أبيض', 'bg-white text-[#14231D]'],
                          ['night', 'ليلي مريح', 'bg-[#061326] text-[#EAE4D3]'],
                        ] as Array<[MushafTheme, string, string]>
                      ).map(([mode, label, preview]) => {
                        const active = settings.mushafTheme === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => onUpdateSettings({ mushafTheme: mode })}
                            className={`p-3 rounded-xl border text-xs font-semibold cursor-pointer ${preview} ${
                              active ? 'ring-2 ring-[#E6C677] border-[#E6C677]' : 'border-[#0B2442]/20'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: Reciters */}
              {drawerTab === 'reciter' && (
                <div className="p-3 space-y-3">
                  <div className="p-3 rounded-xl bg-[#EDF1F7] dark:bg-[#142921] border border-[#E6C677]/35 text-[11px] leading-5 text-[#2C423A] dark:text-[#C5D6CF]">
                    القارئ الحالي: <strong>{selectedReciter.name}</strong>.
                    {ayahReciterInfo.isFallback && (
                      <span className="block mt-1 text-[#8A6721] dark:text-[#E6C677]">
                        ملاحظة: عند الضغط على آية منفردة يُشغّل صوت ({ayahReciterInfo.label}) لعدم توفر تقطيع آي منفصل لهذا القارئ، بينما السورة كاملة تعمل بصوت ({selectedReciter.name}) مباشرة.
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenListen(currentSurah.number);
                    }}
                    className="w-full py-3 rounded-xl bg-[#0B2442] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Headphones className="w-4 h-4 text-[#E6C677]" />
                    <span>تشغيل سورة {currentSurah.name} كاملة (مع المقامات)</span>
                  </button>

                  <div className="divide-y divide-[#0B2442]/10 dark:divide-white/10 rounded-xl border border-[#0B2442]/12 dark:border-white/12 bg-white dark:bg-[#071A31] overflow-hidden">
                    {RECITERS.map((r) => {
                      const active = r.id === settings.defaultReciterId;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => onUpdateSettings({ defaultReciterId: r.id })}
                          className={`w-full px-3.5 py-3 text-right flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#0B2442]/10 dark:bg-[#E6C677]/15'
                              : 'hover:bg-[#0B2442]/5 dark:hover:bg-white/5'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{r.name}</p>
                            <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
                              {r.regionLabel} · {r.style} · {r.riwayah}
                            </p>
                          </div>
                          {active && <Check className="w-4 h-4 text-[#0B2442] dark:text-[#E6C677] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Drawer Footer Quick Actions */}
            <div className="p-3 border-t border-[#0B2442]/12 dark:border-white/12 bg-white dark:bg-[#071A31] grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleAboutSurah}
                className="min-h-[42px] rounded-xl border border-[#0B2442]/20 dark:border-white/20 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Info className="w-4 h-4 text-[#0B2442] dark:text-[#E6C677]" />
                <span>عن السورة</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  setShowSearch(true);
                }}
                className="min-h-[42px] rounded-xl border border-[#0B2442]/20 dark:border-white/20 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Search className="w-4 h-4 text-[#0B2442] dark:text-[#E6C677]" />
                <span>بحث في القرآن</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Ayah Detail & Tafsir Bottom Sheet */}
      {selectedAyah && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4">
          <div className="w-full sm:max-w-xl max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#071A31] p-5 sm:p-6 border border-[#0B2442]/15 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between border-b border-[#0B2442]/10 dark:border-white/10 pb-3">
              <div>
                <h3 className="text-base font-display font-bold">
                  {selectedAyah.surahName} · آية {selectedAyah.numberInSurah}
                </h3>
                <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                  صفحة {selectedAyah.page} · جزء {selectedAyah.juz} · القارئ: {ayahReciterInfo.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAyah(null)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className={`text-2xl leading-loose text-center p-4 rounded-xl bg-[#EDF1F7] text-[#1F1A11] ${activeFontClass}`}>
              {selectedAyah.text}
            </p>

            {/* Quick actions */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => togglePlayAyah(selectedAyah)}
                className="px-3.5 py-2 rounded-xl bg-[#0B2442] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                {playingAyahNum === selectedAyah.number ? (
                  <Square className="w-3.5 h-3.5 fill-current" />
                ) : (
                  <Play className="w-3.5 h-3.5 fill-current" />
                )}
                <span>{playingAyahNum === selectedAyah.number ? 'إيقاف' : 'استماع للآية'}</span>
              </button>
              <button
                type="button"
                onClick={() => setRepeatAyah((r) => !r)}
                className={`px-3 py-2 rounded-xl border text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                  repeatAyah
                    ? 'border-[#0B2442] bg-[#0B2442]/10 text-[#0B2442] dark:text-[#E6C677]'
                    : 'border-[#0B2442]/20 dark:border-white/20'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
                <span>تكرار</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onSaveBookmark({
                    id: `ayah-${selectedAyah.number}`,
                    type: 'ayah',
                    title: `${selectedAyah.surahName} — آية ${selectedAyah.numberInSurah}`,
                    text: selectedAyah.text,
                    source: `صفحة ${selectedAyah.page}`,
                    meta: { page: selectedAyah.page, surah: selectedAyah.surahNumber },
                    createdAt: new Date().toISOString(),
                  });
                  setCopiedMsg('تم حفظ الآية في المفضلة');
                }}
                className="px-3 py-2 rounded-xl border border-[#0B2442]/20 dark:border-white/20 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Bookmark className="w-3.5 h-3.5" />
                <span>حفظ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(
                    `${selectedAyah.text} [${selectedAyah.surahName}: ${selectedAyah.numberInSurah}]`
                  );
                  setCopiedMsg('تم نسخ الآية');
                }}
                className="px-3 py-2 rounded-xl border border-[#0B2442]/20 dark:border-white/20 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>نسخ</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const shareText = `${selectedAyah.text}\n[${selectedAyah.surahName}: ${selectedAyah.numberInSurah}] — عبر تطبيق الدين الإسلامي`;
                  if (navigator.share) {
                    navigator.share({ text: shareText }).catch(() => {});
                  } else {
                    navigator.clipboard?.writeText(shareText);
                    setCopiedMsg('تم تجهيز النص للمشاركة');
                  }
                }}
                className="px-3 py-2 rounded-xl border border-[#0B2442]/20 dark:border-white/20 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>مشاركة</span>
              </button>
            </div>

            {copiedMsg && (
              <p className="text-xs text-[#0B2442] dark:text-[#E6C677]">{copiedMsg}</p>
            )}

            <div className="space-y-3 pt-2 border-t border-[#0B2442]/10 dark:border-white/10">
              <div>
                <h4 className="text-xs font-semibold text-[#8A6721] dark:text-[#E6C677] mb-1">
                  التفسير الميسر
                </h4>
                {loadingTafsir ? (
                  <p className="text-xs opacity-60 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    جارٍ تحميل التفسير...
                  </p>
                ) : (
                  <p className="text-sm leading-7 text-[#2A3F37] dark:text-[#CAD8D2]">{tafsir}</p>
                )}
              </div>
              {translation && (
                <div className="pt-2 border-t border-[#0B2442]/8 dark:border-white/8">
                  <h4 className="text-xs font-semibold text-[#8A6721] dark:text-[#E6C677] mb-1">
                    الترجمة الإنجليزية (Sahih International)
                  </h4>
                  <p className="text-xs leading-6 text-[#4A5E56] dark:text-[#9CB0A7]" dir="ltr">
                    {translation}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Quran Search Modal */}
      {showSearch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-[#071A31] border border-[#0B2442]/15 dark:border-white/10 overflow-hidden">
            <div className="p-4 border-b border-[#0B2442]/10 dark:border-white/10 flex items-center justify-between">
              <h3 className="text-lg font-display font-bold">البحث في القرآن الكريم</h3>
              <button
                type="button"
                onClick={() => setShowSearch(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-black/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSearchQuran} className="p-3 flex gap-2 border-b border-[#0B2442]/10 dark:border-white/10">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="اكتب كلمة أو جزءًا من آية..."
                className="flex-1 rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-transparent px-3.5 py-2 text-sm"
                autoFocus
              />
              <button
                type="submit"
                disabled={searching}
                className="px-4 rounded-xl bg-[#0B2442] text-white text-sm cursor-pointer disabled:opacity-60"
              >
                {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : 'بحث'}
              </button>
            </form>
            <div className="flex-1 overflow-y-auto divide-y divide-[#0B2442]/8 dark:divide-white/8 p-2">
              {searchResults.length === 0 ? (
                <p className="text-center text-xs text-[#5B6F67] dark:text-[#9CB0A7] py-8">
                  اكتب كلمة للبحث في آيات القرآن الكريم (يتطلب اتصالًا بالإنترنت).
                </p>
              ) : (
                searchResults.map((m, idx) => (
                  <button
                    key={`${m.globalNumber}-${idx}`}
                    type="button"
                    onClick={() => {
                      setShowSearch(false);
                      turnToPage(getSurahMeta(m.surahNumber).startPage);
                    }}
                    className="w-full text-right p-3 rounded-xl hover:bg-[#0B2442]/5 cursor-pointer space-y-1"
                  >
                    <p className="text-xs font-semibold text-[#8A6721] dark:text-[#E6C677]">
                      {m.surahName} · آية {m.numberInSurah}
                    </p>
                    <p className={`text-sm leading-8 ${activeFontClass}`}>{m.text}</p>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* About Surah Scholarly Modal */}
      {aboutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#071A31] p-6 border border-[#0B2442]/15 dark:border-white/10 space-y-4">
            <div className="flex items-center justify-between border-b border-[#0B2442]/10 dark:border-white/10 pb-3">
              <div>
                <h3 className="text-xl font-display font-bold">عن سورة {currentSurah.name}</h3>
                <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                  {currentSurah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} · {currentSurah.ayahCount} آية · جزء {currentSurah.startJuz}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAboutOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-black/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {aboutLoading && (
              <div className="py-12 text-center text-sm space-y-2">
                <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#0B2442] dark:text-[#E6C677]" />
                <p>جارٍ إعداد البطاقة العلمية الموثقة للسورة...</p>
              </div>
            )}

            {aboutError && (
              <p className="text-sm text-amber-700 dark:text-amber-400 py-6 text-center">{aboutError}</p>
            )}

            {aboutData && (
              <div className="space-y-4 text-sm leading-7">
                <div>
                  <h4 className="font-semibold text-[#0B2442] dark:text-[#E6C677]">سبب التسمية</h4>
                  <p>{aboutData.namingReason}</p>
                </div>
                <div>
                  <h4 className="font-semibold text-[#0B2442] dark:text-[#E6C677]">سياق النزول</h4>
                  <p>{aboutData.contextOfRevelation}</p>
                </div>
                <div>
                  <h4 className="font-semibold text-[#0B2442] dark:text-[#E6C677]">أسباب النزول الثابتة</h4>
                  <p>{aboutData.confirmedReasons}</p>
                </div>
                <div>
                  <h4 className="font-semibold text-[#8A6721] dark:text-[#E6C677]">الروايات المختلف فيها</h4>
                  <p>{aboutData.disputedReports}</p>
                </div>
                {aboutData.mainTopics?.length > 0 && (
                  <div>
                    <h4 className="font-semibold text-[#0B2442] dark:text-[#E6C677]">موضوعات السورة</h4>
                    <ul className="list-disc list-inside space-y-1">
                      {aboutData.mainTopics.map((t, i) => <li key={i}>{t}</li>)}
                    </ul>
                  </div>
                )}
                {aboutData.storiesInSurah?.length > 0 && (
                  <div>
                    <h4 className="font-semibold text-[#0B2442] dark:text-[#E6C677]">القصص الواردة فيها</h4>
                    <ul className="list-disc list-inside space-y-1">
                      {aboutData.storiesInSurah.map((t, i) => <li key={i}>{t}</li>)}
                    </ul>
                  </div>
                )}
                {aboutData.keyRulingsAndMeanings?.length > 0 && (
                  <div>
                    <h4 className="font-semibold text-[#0B2442] dark:text-[#E6C677]">أهم الأحكام والمعاني</h4>
                    <ul className="list-disc list-inside space-y-1">
                      {aboutData.keyRulingsAndMeanings.map((t, i) => <li key={i}>{t}</li>)}
                    </ul>
                  </div>
                )}
                {aboutData.lessonsLearned?.length > 0 && (
                  <div>
                    <h4 className="font-semibold text-[#0B2442] dark:text-[#E6C677]">الدروس المستفادة</h4>
                    <ul className="list-disc list-inside space-y-1">
                      {aboutData.lessonsLearned.map((t, i) => <li key={i}>{t}</li>)}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
