import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  BookText,
  CheckCircle2,
  Compass,
  Download,
  GraduationCap,
  HardDrive,
  Headphones,
  HeartHandshake,
  Landmark,
  Library,
  Loader2,
  Pause,
  Play,
  Repeat,
  ScrollText,
  Sparkles,
  Square,
  Target,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { RECITERS, SURAHS } from '../data/quranMeta';
import { fetchMushafPage } from '../services/quranService';
import {
  downloadSurahAudio,
  formatBytes,
  getOfflineAudioObjectUrl,
  removeDownloadedAudio,
  storage,
} from '../services/storage';
import { AppScreen, DownloadedSurah, UserSettings } from '../types/app';
import { PageHeader } from './CommonUI';

const QUOTA_OPTIONS_MB = [100, 250, 500, 1024, 2048];

function getSurahMp3Url(baseUrl: string, surahNumber: number): string {
  const clean = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  return `${clean}${String(surahNumber).padStart(3, '0')}.mp3`;
}

export function OfflineHubView({
  settings,
  onUpdateSettings,
  onNavigate,
  onBack,
}: {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onNavigate: (s: AppScreen) => void;
  onBack: () => void;
}) {
  const [downloads, setDownloads] = useState<DownloadedSurah[]>(() => storage.getDownloads());
  const [selectedReciterId, setSelectedReciterId] = useState<string>(
    settings.defaultReciterId || 'minshawi'
  );
  const [quotaMb, setQuotaMb] = useState<number>(settings.offlineDataQuotaMb || 250);
  const [deviceUsedBytes, setDeviceUsedBytes] = useState<number>(0);

  // Batch download state
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [batchLabel, setBatchLabel] = useState('');
  const [batchDone, setBatchDone] = useState(0);
  const [batchTotal, setBatchTotal] = useState(0);
  const [batchCurrentPct, setBatchCurrentPct] = useState(0);
  const [batchNote, setBatchNote] = useState('');
  const cancelRef = useRef(false);

  // Mushaf full text pages download state
  const [downloadingPages, setDownloadingPages] = useState(false);
  const [pagesProgress, setPagesProgress] = useState(0);

  // Offline quick audio player
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const reciter = useMemo(
    () => RECITERS.find((r) => r.id === selectedReciterId) || RECITERS[0],
    [selectedReciterId]
  );

  const refreshDeviceQuota = () => {
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => setDeviceUsedBytes(est.usage || 0))
        .catch(() => {});
    }
  };

  useEffect(() => {
    refreshDeviceQuota();
    return () => {
      cancelRef.current = true;
      audioRef.current?.pause();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, []);

  const totalDownloadedBytes = useMemo(
    () => downloads.reduce((sum, d) => sum + (d.sizeBytes || 0), 0),
    [downloads]
  );
  const reciterDownloadedCount = useMemo(
    () => downloads.filter((d) => d.reciterId === reciter.id).length,
    [downloads, reciter.id]
  );
  const quotaTargetBytes = quotaMb * 1024 * 1024;
  const quotaPct = Math.min(100, Math.round((totalDownloadedBytes / quotaTargetBytes) * 100));

  // STRICTLY offline-capable sections ONLY (no Ask Sheikh, no Radio, no Online AI)
  const offlineSections: Array<{
    id: AppScreen;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'quran', label: 'المصحف الشريف', icon: BookOpen },
    { id: 'prayers', label: 'مواقيت الصلاة والأذان', icon: Landmark },
    { id: 'qibla', label: 'اتجاه القبلة', icon: Compass },
    { id: 'azkar', label: 'الأذكار والأدعية', icon: HeartHandshake },
    { id: 'tasbeeh', label: 'السبحة', icon: Sparkles },
    { id: 'repeat', label: 'التكرار (صوت بشري)', icon: Repeat },
    { id: 'khatma', label: 'ختمة القرآن', icon: Target },
    { id: 'hadith', label: 'الحديث والسنة', icon: ScrollText },
    { id: 'learn-prayer', label: 'تعلم الصلاة', icon: BookText },
    { id: 'tajweed', label: 'دروس التجويد', icon: GraduationCap },
    { id: 'stories', label: 'القصص والسور', icon: Library },
    { id: 'quran-listen', label: 'القرآن المسموع', icon: Headphones },
  ];

  const handleBatchDownload = async (mode: 'full-quran' | 'fill-quota') => {
    if (!navigator.onLine) {
      setBatchNote('يجب الاتصال بالإنترنت لتنزيل سور جديدة، وبعد التنزيل تعمل للأبد بدون نت.');
      return;
    }
    cancelRef.current = false;
    setDownloadingAll(true);
    setBatchNote('');
    setBatchDone(0);
    setBatchCurrentPct(0);

    const existingKeys = new Set(storage.getDownloads().map((d) => d.key));
    const queue = SURAHS.filter((s) => !existingKeys.has(`${reciter.id}_${s.number}`));
    setBatchTotal(queue.length);

    if (queue.length === 0) {
      setBatchNote(`جميع سور القرآن (114) محمّلة بالفعل للشيخ ${reciter.name}.`);
      setDownloadingAll(false);
      return;
    }

    let runningBytes = totalDownloadedBytes;
    let completed = 0;

    for (const surah of queue) {
      if (cancelRef.current) {
        setBatchNote(`تم إيقاف التنزيل مؤقتًا بعد حفظ ${completed} سورة إضافية.`);
        break;
      }
      if (mode === 'fill-quota' && runningBytes >= quotaTargetBytes) {
        setBatchNote(`تم الوصول إلى الحد المختار (${quotaMb >= 1024 ? `${quotaMb / 1024} ج.ب` : `${quotaMb} م.ب`}) وحفظ البيانات الإضافية بنجاح.`);
        break;
      }
      setBatchLabel(`سورة ${surah.name} — ${reciter.name}`);
      setBatchCurrentPct(0);
      try {
        const url = getSurahMp3Url(reciter.baseUrl, surah.number);
        const rec = await downloadSurahAudio(
          url,
          {
            key: `${reciter.id}_${surah.number}`,
            reciterId: reciter.id,
            reciterName: reciter.name,
            surahNumber: surah.number,
            surahName: surah.name,
            url,
          },
          (pct) => setBatchCurrentPct(pct)
        );
        runningBytes += rec.sizeBytes;
        completed += 1;
        setBatchDone(completed);
        setDownloads(storage.getDownloads());
        refreshDeviceQuota();
      } catch {
        setBatchNote(`تعذر تنزيل سورة ${surah.name} مؤقتًا، يتم المتابعة للسورة التالية...`);
      }
    }

    if (!cancelRef.current && completed > 0) {
      setBatchNote(`اكتمل حفظ ${completed} سورة بصوت ${reciter.name} وتعمل الآن بدون إنترنت.`);
    }
    setDownloadingAll(false);
    setBatchLabel('');
  };

  const handleDownloadMushafPages = async () => {
    if (!navigator.onLine) {
      setBatchNote('اتصل بالإنترنت أولًا لتنزيل صفحات المصحف النصية.');
      return;
    }
    cancelRef.current = false;
    setDownloadingPages(true);
    setPagesProgress(0);
    setBatchNote('');
    let saved = 0;
    for (let p = 1; p <= 604; p++) {
      if (cancelRef.current) break;
      try {
        await fetchMushafPage(p);
        saved += 1;
      } catch {
        // skip and continue
      }
      if (p % 4 === 0 || p === 604) {
        setPagesProgress(Math.round((p / 604) * 100));
      }
    }
    setDownloadingPages(false);
    setBatchNote(
      saved >= 600
        ? 'تم حفظ المصحف كاملًا (604 صفحة) للقراءة بدون إنترنت!'
        : `تم حفظ ${saved} صفحة من المصحف للقراءة بدون إنترنت.`
    );
  };

  const handlePlayOfflineSurah = async (d: DownloadedSurah) => {
    const el = audioRef.current;
    if (!el) return;
    if (playingKey === d.key) {
      el.pause();
      setPlayingKey(null);
      return;
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    const localUrl = await getOfflineAudioObjectUrl(d.url);
    if (!localUrl) return;
    objectUrlRef.current = localUrl;
    el.src = localUrl;
    el.currentTime = 0;
    el.play()
      .then(() => setPlayingKey(d.key))
      .catch(() => setPlayingKey(null));
  };

  const handleSelectQuota = (mb: number) => {
    setQuotaMb(mb);
    onUpdateSettings({ offlineDataQuotaMb: mb });
  };

  return (
    <div className="space-y-5 pb-12 max-w-4xl mx-auto">
      <audio
        ref={audioRef}
        onEnded={() => setPlayingKey(null)}
        onPause={() => setPlayingKey(null)}
      />

      <PageHeader
        title="وضع بدون نت"
        subtitle="كل الأقسام والتلاوات والبيانات التي تعمل دون الحاجة للإنترنت"
        onBack={onBack}
      />

      {/* Offline Mode Hero Status */}
      <div className="rounded-3xl p-5 bg-gradient-to-l from-[#071A31] to-[#084434] border border-[#E6C677]/60 text-white flex flex-wrap items-center justify-between gap-4 shadow-md">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#F3D992]/15 border border-[#F3D992]/40 text-[#F3D992] flex items-center justify-center shrink-0">
            <WifiOff className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-display font-bold text-[#F3D992]">
              الصفحة الرئيسية — بدون إنترنت
            </h2>
            <p className="text-xs text-white/80 leading-6">
              تم إخفاء الخدمات التي تتطلب إنترنت (اسأل الشيخ، الإذاعة المباشرة، البحث الذكي).
            </p>
          </div>
        </div>
        <div className="text-left">
          <p className="text-xs text-[#E6C677]">المساحة المحفوظة للتلاوات</p>
          <p className="text-xl font-bold tabular-nums">{formatBytes(totalDownloadedBytes)}</p>
        </div>
      </div>

      {/* Offline-ONLY Sections Grid */}
      <section className="space-y-2.5">
        <h3 className="text-sm font-display font-bold text-[#0B2442] dark:text-[#E6C677] px-1">
          الأقسام التي تعمل بدون نت ({offlineSections.length})
        </h3>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
          {offlineSections.map((sec) => {
            const Icon = sec.icon;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => onNavigate(sec.id)}
                className="p-3 rounded-2xl bg-white dark:bg-[#071A31] border border-[#0B2442]/12 dark:border-white/12 flex flex-col items-center gap-2 text-center hover:border-[#E6C677] transition-colors cursor-pointer"
              >
                <span className="w-11 h-11 rounded-full bg-[#0B2442] text-[#F3D992] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-bold leading-snug line-clamp-2">
                  {sec.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Extra Offline Data Packs (MB / GB selector) */}
      <section className="rounded-3xl p-5 bg-white dark:bg-[#071A31] border border-[#E6C677]/45 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#E6C677]/15 text-[#8A6721] dark:text-[#F3D992] flex items-center justify-center shrink-0">
              <HardDrive className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-display font-bold">
                تنزيل بيانات إضافية (اختر الحجم: ميجابايت / جيجابايت)
              </h3>
              <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                اختر المساحة التي تريد تخزينها داخل التطبيق لتستخدمها عند انقطاع الإنترنت
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {QUOTA_OPTIONS_MB.map((mb) => {
            const label = mb >= 1024 ? `${mb / 1024} جيجا` : `${mb} ميجا`;
            const active = quotaMb === mb;
            return (
              <button
                key={mb}
                type="button"
                onClick={() => handleSelectQuota(mb)}
                className={`px-4 py-2 rounded-xl border text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0B2442] text-[#F3D992] border-[#0B2442]'
                    : 'bg-[#F4F6FA] dark:bg-[#040F1E] border-[#0B2442]/15 dark:border-white/15'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {/* Storage Usage Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">
              المحفوظ: {formatBytes(totalDownloadedBytes)} /{' '}
              {quotaMb >= 1024 ? `${quotaMb / 1024} ج.ب` : `${quotaMb} م.ب`}
            </span>
            <span className="tabular-nums text-[#8A6721] dark:text-[#E6C677] font-bold">
              {quotaPct}%
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-[#0B2442]/10 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full bg-gradient-to-l from-[#F3D992] to-[#0B2442] transition-all"
              style={{ width: `${quotaPct}%` }}
            />
          </div>
          {deviceUsedBytes > 0 && (
            <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
              إجمالي مساحة التطبيق على جهازك: {formatBytes(deviceUsedBytes)}
            </p>
          )}
        </div>
      </section>

      {/* Full Quran Audio Download by Reciter */}
      <section className="rounded-3xl p-5 bg-white dark:bg-[#071A31] border border-[#0B2442]/15 dark:border-white/15 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#0B2442]/10 dark:bg-[#E6C677]/15 text-[#0B2442] dark:text-[#F3D992] flex items-center justify-center shrink-0">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-display font-bold">
              تنزيل القرآن الكريم كاملًا بالشيخ الذي تختاره
            </h3>
            <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
              اختر القارئ ونزّل السور أو المصحف كاملًا (114 سورة) أو حسب الميجا/الجيجا المختارة
            </p>
          </div>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold block">اختر الشيخ:</label>
          <select
            value={selectedReciterId}
            onChange={(e) => setSelectedReciterId(e.target.value)}
            disabled={downloadingAll}
            className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#040F1E] px-3.5 py-2.5 text-sm"
          >
            {RECITERS.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name} ({r.style} · {r.regionLabel})
              </option>
            ))}
          </select>
          <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
            المحفوظ لهذا الشيخ حاليًا: {reciterDownloadedCount} من 114 سورة
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {!downloadingAll ? (
            <>
              <button
                type="button"
                onClick={() => void handleBatchDownload('fill-quota')}
                className="min-h-[48px] px-4 rounded-xl bg-gradient-to-l from-[#0B2442] to-[#10325A] border border-[#E6C677]/60 text-[#F3D992] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <HardDrive className="w-4 h-4" />
                <span>
                  تنزيل حتى {quotaMb >= 1024 ? `${quotaMb / 1024} جيجا` : `${quotaMb} ميجا`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void handleBatchDownload('full-quran')}
                className="min-h-[48px] px-4 rounded-xl border border-[#0B2442]/25 dark:border-[#E6C677]/45 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer hover:bg-[#0B2442]/5"
              >
                <Download className="w-4 h-4" />
                <span>تنزيل المصحف كاملًا (114 سورة)</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => {
                cancelRef.current = true;
              }}
              className="sm:col-span-2 min-h-[48px] px-4 rounded-xl bg-red-600 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
            >
              <Square className="w-4 h-4 fill-current" />
              <span>إيقاف التنزيل مؤقتًا</span>
            </button>
          )}
        </div>

        {/* Download Progress */}
        {downloadingAll && (
          <div className="rounded-2xl p-3.5 bg-[#EDF1F7] dark:bg-[#0E2847] border border-[#E6C677]/40 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold flex items-center gap-1.5 truncate">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                {batchLabel || 'جارٍ التحضير...'}
              </span>
              <span className="tabular-nums font-bold shrink-0">
                {batchDone} / {batchTotal} ({batchCurrentPct}%)
              </span>
            </div>
            <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#0B2442] dark:bg-[#E6C677] transition-all"
                style={{ width: `${batchCurrentPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Full Mushaf Text Download (604 pages) */}
        <div className="pt-3 border-t border-[#0B2442]/10 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold">تنزيل صفحات المصحف النصية كاملةً (604 صفحة)</p>
            <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
              حجم صغير جدًا (~4 م.ب فقط) لقراءة المصحف كاملًا دون إنترنت
            </p>
          </div>
          <button
            type="button"
            disabled={downloadingPages}
            onClick={() => void handleDownloadMushafPages()}
            className="px-4 py-2 rounded-xl border border-[#0B2442]/25 dark:border-[#E6C677]/45 text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {downloadingPages ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span className="tabular-nums">{pagesProgress}%</span>
              </>
            ) : (
              <>
                <BookOpen className="w-3.5 h-3.5" />
                <span>حفظ المصحف كاملًا</span>
              </>
            )}
          </button>
        </div>

        {batchNote && (
          <div className="rounded-xl p-3 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-400/40 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{batchNote}</span>
          </div>
        )}
      </section>

      {/* Downloaded Surahs Offline Library */}
      <section className="rounded-3xl p-5 bg-white dark:bg-[#071A31] border border-[#0B2442]/12 dark:border-white/12 space-y-3">
        <h3 className="text-sm font-display font-bold">
          التلاوات المحفوظة للاستماع بدون نت ({downloads.length})
        </h3>
        {downloads.length === 0 ? (
          <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] leading-6">
            لا توجد سور محمّلة بعد. اختر شيخًا بالأعلى واضغط «تنزيل» للاستماع في أي وقت دون إنترنت.
          </p>
        ) : (
          <div className="divide-y divide-[#0B2442]/8 dark:divide-white/8 max-h-80 overflow-y-auto">
            {downloads.map((d) => {
              const isPlaying = playingKey === d.key;
              return (
                <div key={d.key} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">سورة {d.surahName}</p>
                    <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
                      {d.reciterName} · {formatBytes(d.sizeBytes)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handlePlayOfflineSurah(d)}
                      className="w-9 h-9 rounded-full bg-[#0B2442] text-[#F3D992] flex items-center justify-center cursor-pointer"
                      aria-label={isPlaying ? 'إيقاف' : 'تشغيل'}
                    >
                      {isPlaying ? (
                        <Pause className="w-4 h-4 fill-current" />
                      ) : (
                        <Play className="w-4 h-4 fill-current -mr-0.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (isPlaying) {
                          audioRef.current?.pause();
                          setPlayingKey(null);
                        }
                        await removeDownloadedAudio(d.key, d.url);
                        setDownloads(storage.getDownloads());
                        refreshDeviceQuota();
                      }}
                      className="p-2 text-red-600 cursor-pointer"
                      aria-label="حذف"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
