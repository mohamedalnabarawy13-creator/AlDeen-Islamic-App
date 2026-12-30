import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Download,
  Infinity as InfinityIcon,
  Loader2,
  Mic,
  Pause,
  Play,
  Repeat,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Trash2,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  getSurahAudioUrl,
  getSurahMeta,
  RECITERS,
  SURAHS,
} from '../data/quranMeta';
import {
  downloadSurahAudio,
  formatBytes,
  getOfflineAudioObjectUrl,
  removeDownloadedAudio,
  storage,
} from '../services/storage';
import { DownloadedSurah, ReciterInfo, UserSettings } from '../types/app';
import { APP_ASSETS } from '../data/assets';
import { ResilientImage } from './CommonUI';

interface QuranListenFlowProps {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  initialSurah?: number;
  onCloseToQuran: () => void;
}

type RecitationMode = 'all' | 'tarteel' | 'tajweed';
type FlowStep = 'surah' | 'reciter' | 'player';

const LOCAL_MINSHAWI_FATIHAH_URL = '/audio/minshawi-fatihah-nahawand.mp3';

function getReciterInitials(name: string): string {
  const cleaned = name
    .replace(/^(الشيخ|القارئ)\s+/, '')
    .replace(/\([^)]+\)/g, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[parts.length - 1][0]}`;
  return cleaned.slice(0, 2);
}

function getSurahNumberForReciter(reciter: ReciterInfo, desired: number): number {
  if (!reciter.availableSurahs || reciter.availableSurahs.length === 0) return desired;
  if (reciter.availableSurahs.includes(desired)) return desired;
  return reciter.availableSurahs[0];
}

export function QuranListenFlow({
  settings,
  onUpdateSettings,
  initialSurah = 1,
  onCloseToQuran,
}: QuranListenFlowProps) {
  const [step, setStep] = useState<FlowStep>('reciter');
  const [selectedSurah, setSelectedSurah] = useState(initialSurah);
  const [recMode, setRecMode] = useState<RecitationMode>('all');
  const [selectedReciterId, setSelectedReciterId] = useState(
    () => RECITERS.find((r) => r.id === settings.defaultReciterId)?.id || 'minshawi'
  );
  const [surahQuery, setSurahQuery] = useState('');
  const [reciterQuery, setReciterQuery] = useState('');
  const [reciterRegion, setReciterRegion] = useState<'all' | 'egypt' | 'saudi' | 'arab'>('all');
  const [reciterEra, setReciterEra] = useState<'all' | 'classic' | 'contemporary'>('all');
  const [riwayahFilter, setRiwayahFilter] = useState<string>('all');

  // Audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(0.95);
  const [autoNext, setAutoNext] = useState(true);
  const [repeatSurah, setRepeatSurah] = useState(false);
  const [continuousMode, setContinuousMode] = useState(false);
  const [audioError, setAudioError] = useState('');
  const [isOfflineSource, setIsOfflineSource] = useState(false);

  // Offline downloads
  const [downloads, setDownloads] = useState<DownloadedSurah[]>(() => storage.getDownloads());
  const [downloading, setDownloading] = useState(false);
  const [dlProgress, setDlProgress] = useState(0);
  const [dlMessage, setDlMessage] = useState('');

  const reciter = useMemo(
    () => RECITERS.find((r) => r.id === selectedReciterId) || RECITERS[0],
    [selectedReciterId]
  );

  const effectiveSurahNumber = getSurahNumberForReciter(reciter, selectedSurah);
  const surah = getSurahMeta(effectiveSurahNumber);

  const filteredReciters = useMemo(() => {
    const q = reciterQuery.trim();
    return RECITERS.filter((r) => {
      if (recMode === 'tarteel' && r.style !== 'مرتل') return false;
      if (recMode === 'tajweed' && !r.style.includes('مجود')) return false;
      if (reciterRegion !== 'all' && r.region !== reciterRegion) return false;
      if (reciterEra !== 'all' && r.era !== reciterEra) return false;
      if (riwayahFilter !== 'all' && r.riwayah !== riwayahFilter) return false;
      if (q) {
        const hay = `${r.name} ${r.regionLabel} ${r.riwayah} ${r.style} ${r.styleCharacter || ''} ${(r.famousRecordings || []).join(' ')}`;
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [recMode, reciterRegion, reciterEra, riwayahFilter, reciterQuery]);

  const availableSurahList = useMemo(() => {
    const q = surahQuery.trim();
    const base = reciter.availableSurahs
      ? SURAHS.filter((s) => reciter.availableSurahs!.includes(s.number))
      : SURAHS;
    return base.filter((s) => !q || s.name.includes(q) || String(s.number).includes(q));
  }, [reciter, surahQuery]);

  const riwayatOptions = useMemo(
    () => ['all', ...Array.from(new Set(RECITERS.map((r) => r.riwayah)))],
    []
  );

  const isSpecialLocalFatihah =
    surah.number === 1 && reciter.id === 'minshawi-mojawad';

  const streamUrl = isSpecialLocalFatihah
    ? LOCAL_MINSHAWI_FATIHAH_URL
    : getSurahAudioUrl(reciter.baseUrl, surah.number);

  const dlKey = isSpecialLocalFatihah
    ? 'minshawi-mojawad_1'
    : `${reciter.id}_${surah.number}`;
  const isDownloaded = isSpecialLocalFatihah || downloads.some((d) => d.key === dlKey);

  // Sync audio playback when entering player or changing surah/reciter
  useEffect(() => {
    if (step !== 'player') return;
    let cancelled = false;
    let objectUrlToRevoke: string | null = null;
    setAudioError('');
    setIsBuffering(true);
    setCurrentTime(0);
    setDuration(0);

    const setup = async () => {
      const cachedUrl = await getOfflineAudioObjectUrl(streamUrl);
      if (cancelled) return;
      const el = audioRef.current;
      if (!el) return;

      if (cachedUrl) {
        objectUrlToRevoke = cachedUrl;
        setIsOfflineSource(true);
        el.src = cachedUrl;
      } else if (isSpecialLocalFatihah) {
        setIsOfflineSource(true);
        el.src = LOCAL_MINSHAWI_FATIHAH_URL;
      } else {
        setIsOfflineSource(false);
        if (!navigator.onLine) {
          setAudioError('هذه السورة غير محمّلة على جهازك وتحتاج اتصالًا بالإنترنت للاستماع.');
          setIsBuffering(false);
          return;
        }
        el.src = streamUrl;
      }
      el.volume = volume;
      el.loop = repeatSurah;
      try {
        await el.play();
        if (!cancelled) setIsPlaying(true);
      } catch {
        if (!cancelled) setIsPlaying(false);
      } finally {
        if (!cancelled) setIsBuffering(false);
      }
    };

    void setup();
    return () => {
      cancelled = true;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, effectiveSurahNumber, selectedReciterId, streamUrl, isSpecialLocalFatihah]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.loop = repeatSurah;
  }, [repeatSurah]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const handleTogglePlay = () => {
    const el = audioRef.current;
    if (!el) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => setAudioError('تعذر بدء التشغيل من الخادم الآن، حاول مجددًا.'));
    }
  };

  const stepSurah = (dir: -1 | 1) => {
    const list = reciter.availableSurahs || SURAHS.map((s) => s.number);
    const idx = list.indexOf(effectiveSurahNumber);
    if (idx === -1) {
      setSelectedSurah(list[0]);
      return;
    }
    const nextIdx = idx + dir;
    if (nextIdx >= 0 && nextIdx < list.length) {
      setSelectedSurah(list[nextIdx]);
    } else if (continuousMode && list.length > 0) {
      setSelectedSurah(dir === 1 ? list[0] : list[list.length - 1]);
    }
  };

  const handleEnded = () => {
    if (repeatSurah) return;
    if (autoNext || continuousMode) {
      stepSurah(1);
    } else {
      setIsPlaying(false);
    }
  };

  const handleDownload = async () => {
    setDlMessage('');
    setDlProgress(0);
    if (!navigator.onLine) {
      setDlMessage('التنزيل يحتاج اتصالًا بالإنترنت.');
      return;
    }
    setDownloading(true);
    try {
      const rec = await downloadSurahAudio(
        streamUrl,
        {
          key: dlKey,
          reciterId: reciter.id,
          reciterName: reciter.name,
          surahNumber: surah.number,
          surahName: surah.name,
          url: streamUrl,
        },
        (pct, loaded, total) => {
          setDlProgress(pct);
          setDlMessage(
            total > 0
              ? `جارٍ التنزيل... ${pct}% (${formatBytes(loaded)} / ${formatBytes(total)})`
              : `جارٍ التنزيل... ${formatBytes(loaded)}`
          );
        }
      );
      setDownloads(storage.getDownloads());
      setDlProgress(100);
      setDlMessage(`تم التنزيل بنجاح (${formatBytes(rec.sizeBytes)}) وتعمل الآن دون إنترنت.`);
    } catch (e) {
      setDlProgress(0);
      setDlMessage(e instanceof Error ? e.message : 'تعذر تنزيل السورة الآن.');
    } finally {
      setDownloading(false);
    }
  };

  const handleDeleteDownload = async (d: DownloadedSurah) => {
    await removeDownloadedAudio(d.key, d.url);
    setDownloads(storage.getDownloads());
  };

  const formatTime = (sec: number) => {
    if (!sec || !Number.isFinite(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-5 pb-10">
      <audio
        ref={audioRef}
        onLoadedMetadata={(e) => setDuration((e.target as HTMLAudioElement).duration || 0)}
        onTimeUpdate={(e) => setCurrentTime((e.target as HTMLAudioElement).currentTime || 0)}
        onWaiting={() => setIsBuffering(true)}
        onCanPlay={() => setIsBuffering(false)}
        onEnded={handleEnded}
        onError={() => {
          setIsBuffering(false);
          setIsPlaying(false);
          setAudioError('تعذر تشغيل التلاوة حاليًا من المصدر، تحقق من الاتصال أو اختر سورة/قارئًا آخر.');
        }}
      />

      {/* Top Header with crisp Red X exit */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#0B2442]/10 dark:border-white/10">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold">
            {step === 'reciter' && 'مكتبة القراء والتلاوات'}
            {step === 'surah' && `اختيار السورة — ${reciter.name}`}
            {step === 'player' && `سورة ${surah.name}`}
          </h1>
          <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
            {step === 'reciter' && `${RECITERS.length} قارئًا ومصحفًا موثقًا بروابط صوتية حقيقية · بدون اختيار مقامات يدوي`}
            {step === 'surah' && `${reciter.riwayah} · ${reciter.style} · ${reciter.availableSurahs ? `${reciter.availableSurahs.length} سورة متاحة` : '114 سورة كاملة'}`}
            {step === 'player' && `${reciter.name} · ${reciter.riwayah}`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            audioRef.current?.pause();
            onCloseToQuran();
          }}
          aria-label="إغلاق والخروج"
          title="خروج"
          className="min-h-[42px] min-w-[42px] rounded-xl bg-red-600 text-white hover:bg-red-700 active:scale-95 flex items-center justify-center shadow-sm cursor-pointer transition-all"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Step 1: Verified Reciters Library + Style Profile Filters */}
      {step === 'reciter' && (
        <div className="space-y-4">
          {/* Search + Filters */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 opacity-50" />
              <input
                type="text"
                value={reciterQuery}
                onChange={(e) => setReciterQuery(e.target.value)}
                placeholder="ابحث باسم القارئ (مثال: سيد سعيد، الطبلاوي، المنشاوي، المعيقلي...)"
                className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] pr-10 pl-4 py-3 text-sm"
              />
            </div>

            <div className="flex flex-wrap gap-2 items-center">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B2442]/8 dark:bg-white/10">
                {(
                  [
                    ['all', 'الكل'],
                    ['tarteel', 'مرتل'],
                    ['tajweed', 'مجود'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setRecMode(k)}
                    className={`px-3 py-1.5 rounded-lg text-xs cursor-pointer ${
                      recMode === k
                        ? 'bg-white dark:bg-[#0B2442] text-[#0B2442] dark:text-[#F3D992] font-bold shadow-sm'
                        : 'text-[#4A5E56] dark:text-[#BFD0C9]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B2442]/8 dark:bg-white/10">
                {(
                  [
                    ['all', 'الكل'],
                    ['egypt', 'مصر'],
                    ['saudi', 'السعودية'],
                    ['arab', 'العالم العربي'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setReciterRegion(k)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                      reciterRegion === k
                        ? 'bg-white dark:bg-[#0B2442] text-[#0B2442] dark:text-[#F3D992] font-bold shadow-sm'
                        : 'text-[#4A5E56] dark:text-[#BFD0C9]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0B2442]/8 dark:bg-white/10">
                {(
                  [
                    ['all', 'كل الأجيال'],
                    ['classic', 'كلاسيكي'],
                    ['contemporary', 'معاصر'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setReciterEra(k)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs cursor-pointer ${
                      reciterEra === k
                        ? 'bg-white dark:bg-[#0B2442] text-[#0B2442] dark:text-[#F3D992] font-bold shadow-sm'
                        : 'text-[#4A5E56] dark:text-[#BFD0C9]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <select
                value={riwayahFilter}
                onChange={(e) => setRiwayahFilter(e.target.value)}
                aria-label="تصفية بالرواية"
                className="rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] px-3 py-1.5 text-xs"
              >
                {riwayatOptions.map((rw) => (
                  <option key={rw} value={rw}>
                    {rw === 'all' ? 'جميع الروايات' : rw}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
            تمت إزالة اختيار المقامات اليدوي؛ نعرض لك الآن البطاقة الموثقة لأسلوب كل قارئ وطابعه الصوتي والرواية وأشهر تسجيلاته دون نسب مقام غير موثق.
          </p>

          {/* Expanded Verified Reciters Grid */}
          {filteredReciters.length === 0 ? (
            <p className="text-center text-sm py-10 text-[#5B6F67] dark:text-[#9CB0A7]">
              لا يوجد قارئ مطابق للبحث الحالي.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredReciters.map((r) => {
                const active = r.id === selectedReciterId;
                const dlCount = downloads.filter((d) => d.reciterId === r.id).length;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setSelectedReciterId(r.id);
                      onUpdateSettings({ defaultReciterId: r.id });
                      setSelectedSurah(getSurahNumberForReciter(r, initialSurah));
                      setStep('surah');
                    }}
                    className={`p-4 rounded-2xl border text-right flex flex-col gap-2.5 cursor-pointer transition-all ${
                      active
                        ? 'border-[#E6C677] bg-[#FBF6E8] dark:bg-[#0B2442]'
                        : 'border-[#0B2442]/12 dark:border-white/12 bg-white dark:bg-[#071A31] hover:border-[#E6C677]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="w-12 h-12 rounded-2xl bg-gradient-to-b from-[#0C2A4D] to-[#051427] border border-[#E6C677]/60 text-[#F3D992] font-display font-bold text-base flex items-center justify-center shrink-0 shadow-sm">
                        {getReciterInitials(r.name)}
                      </span>
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <p className="text-sm sm:text-base font-bold leading-snug">{r.name}</p>
                        <p className="text-[11px] font-semibold text-[#8A6721] dark:text-[#E6C677]">
                          {r.regionLabel} · {r.style} · {r.riwayah}
                        </p>
                      </div>
                      <span className="w-9 h-9 rounded-full bg-[#0B2442]/10 dark:bg-[#E6C677]/15 text-[#0B2442] dark:text-[#F3D992] flex items-center justify-center shrink-0">
                        <Play className="w-4 h-4 fill-current -mr-0.5" />
                      </span>
                    </div>

                    {r.styleCharacter && (
                      <p className="text-xs text-[#3C4F67] dark:text-[#C5D5E9] leading-5">
                        {r.styleCharacter}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                      {r.audioQuality && (
                        <span className="px-2 py-0.5 rounded-lg bg-[#0B2442]/8 dark:bg-white/10 text-[#0B2442] dark:text-[#F3D992] font-semibold">
                          {r.audioQuality}
                        </span>
                      )}
                      {r.sourceLabel && (
                        <span className="px-2 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold">
                          مصدر موثق: {r.sourceLabel}
                        </span>
                      )}
                      {dlCount > 0 && (
                        <span className="px-2 py-0.5 rounded-lg bg-[#E6C677]/20 text-[#8A6721] dark:text-[#F3D992] font-bold">
                          محمّل: {dlCount}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Step 2: Reciter Smart Style Profile + Choose Verified Surah */}
      {step === 'surah' && (
        <div className="space-y-4">
          {/* Smart Verified Reciter Style Profile Card */}
          <div className="rounded-3xl p-5 bg-gradient-to-l from-[#071A31] via-[#0B2442] to-[#071A31] border border-[#E6C677]/50 text-white space-y-3 shadow-md">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-14 h-14 rounded-2xl bg-[#E6C677]/15 border border-[#E6C677]/60 text-[#F3D992] font-display font-bold text-lg flex items-center justify-center shrink-0">
                  {getReciterInitials(reciter.name)}
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] text-[#E6C677] flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>بطاقة أسلوب القارئ الموثقة</span>
                  </p>
                  <h2 className="text-lg sm:text-xl font-display font-bold truncate">{reciter.name}</h2>
                  <p className="text-xs text-white/80">
                    {reciter.regionLabel} · {reciter.style} · رواية: <strong>{reciter.riwayah}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStep('reciter')}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-xs cursor-pointer shrink-0"
              >
                تغيير القارئ
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-2 border-t border-white/15">
              <div className="space-y-1">
                <p className="text-[#F3D992] font-bold flex items-center gap-1">
                  <Mic className="w-3.5 h-3.5" />
                  <span>الطابع الصوتي وأسلوب التلاوة</span>
                </p>
                <p className="text-white/90 leading-5">
                  {reciter.styleCharacter || reciter.verifiedMaqamNotes}
                </p>
              </div>
              <div className="space-y-1">
                <p className="text-[#F3D992] font-bold flex items-center gap-1">
                  <Award className="w-3.5 h-3.5" />
                  <span>أشهر السور والتسجيلات المحبوبة</span>
                </p>
                <p className="text-white/90 leading-5">
                  {(reciter.famousRecordings || ['الفاتحة', 'الكهف', 'يس']).join(' · ')}
                </p>
              </div>
            </div>

            <p className="text-[11px] text-white/70 leading-5">
              تنبيه أمانة علمية: الرواية القرآنية ({reciter.riwayah}) وأحكام التجويد تختلف عن الأسلوب الصوتي والتلاوة النغمية، ولا نعرض مقامًا غير موثق للتسجيل نفسه. المصدر الصوتي: {reciter.sourceLabel || 'MP3Quran'}.
            </p>
          </div>

          <input
            type="text"
            value={surahQuery}
            onChange={(e) => setSurahQuery(e.target.value)}
            placeholder="ابحث عن السورة بالاسم أو الرقم..."
            className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] px-4 py-3 text-sm"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {availableSurahList.map((s) => {
              const active = s.number === effectiveSurahNumber;
              const isDl = downloads.some((d) => d.key === `${reciter.id}_${s.number}`);
              return (
                <button
                  key={s.number}
                  type="button"
                  onClick={() => {
                    setSelectedSurah(s.number);
                    setStep('player');
                  }}
                  className={`p-3.5 rounded-xl border text-right flex items-center justify-between cursor-pointer transition-colors ${
                    active
                      ? 'border-[#E6C677] bg-[#FBF6E8] dark:bg-[#0B2442]'
                      : 'border-[#0B2442]/12 dark:border-white/12 bg-white dark:bg-[#071A31] hover:border-[#E6C677]/60'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-lg bg-[#0B2442]/10 dark:bg-[#E6C677]/15 text-[#0B2442] dark:text-[#E6C677] flex items-center justify-center text-xs font-semibold tabular-nums shrink-0">
                      {s.number}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">سورة {s.name}</p>
                      <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                        {s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} · {s.ayahCount} آية
                        {isDl ? ' · محمّلة ✓' : ''}
                      </p>
                    </div>
                  </div>
                  <ArrowLeft className="w-4 h-4 opacity-50 shrink-0" />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setStep('reciter')}
            className="min-h-[42px] px-4 rounded-xl border border-[#0B2442]/20 dark:border-white/20 text-sm flex items-center gap-2 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة لقائمة القراء</span>
          </button>
        </div>
      )}

      {/* Step 3: Audio Player + Reciter Profile + Offline Download */}
      {step === 'player' && (
        <div className="space-y-5 max-w-3xl mx-auto">
          <div className="overflow-hidden rounded-2xl border border-[#E6C677]/35 bg-white dark:bg-[#071A31]">
            <div className="relative h-44 sm:h-52">
              <ResilientImage
                src={APP_ASSETS.quranBanner}
                alt="مصحف مفتوح للاستماع"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#071A31]/95 via-[#071A31]/55 to-transparent flex flex-col justify-end p-5 text-white">
                <p className="text-xs text-[#E6C677]">
                  سورة {surah.number} · {surah.ayahCount} آية · {reciter.style} · {reciter.riwayah} ·{' '}
                  {isOfflineSource ? 'محفوظة دون إنترنت' : 'بث مباشر موثق'}
                </p>
                <h2 className="text-2xl sm:text-3xl font-display font-bold mt-1">
                  سورة {surah.name}
                </h2>
                <p className="text-sm text-white/90">{reciter.name}</p>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Progress Bar */}
              <div className="space-y-1.5">
                <input
                  type="range"
                  min={0}
                  max={duration || 100}
                  value={currentTime}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (audioRef.current) audioRef.current.currentTime = v;
                    setCurrentTime(v);
                  }}
                  aria-label="شريط التقدم"
                  className="w-full accent-[#0B2442] cursor-pointer"
                />
                <div className="flex justify-between text-xs text-[#5B6F67] dark:text-[#9CB0A7] tabular-nums">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>

              {/* Playback Controls */}
              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => stepSurah(-1)}
                  aria-label="السورة السابقة"
                  className="min-h-[46px] min-w-[46px] rounded-full border border-[#0B2442]/20 dark:border-white/20 flex items-center justify-center cursor-pointer"
                >
                  <SkipForward className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                  className="w-16 h-16 rounded-full bg-gradient-to-b from-[#0C2A4D] to-[#051427] border-2 border-[#E6C677] text-[#F3D992] flex items-center justify-center shadow-md cursor-pointer transition-transform active:scale-95"
                >
                  {isBuffering ? (
                    <Loader2 className="w-7 h-7 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="w-7 h-7 fill-current" />
                  ) : (
                    <Play className="w-7 h-7 fill-current -mr-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => stepSurah(1)}
                  aria-label="السورة التالية"
                  className="min-h-[46px] min-w-[46px] rounded-full border border-[#0B2442]/20 dark:border-white/20 flex items-center justify-center cursor-pointer"
                >
                  <SkipBack className="w-5 h-5" />
                </button>
              </div>

              {audioError && (
                <p className="text-xs text-center text-amber-700 dark:text-amber-400">{audioError}</p>
              )}

              {/* Modes & Volume */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#0B2442]/10 dark:border-white/10">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setRepeatSurah((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 cursor-pointer ${
                      repeatSurah
                        ? 'bg-[#0B2442] text-[#F3D992] border-[#E6C677]'
                        : 'border-[#0B2442]/20 dark:border-white/20'
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    <span>تكرار السورة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoNext((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                      autoNext
                        ? 'bg-[#0B2442] text-[#F3D992] border-[#E6C677]'
                        : 'border-[#0B2442]/20 dark:border-white/20'
                    }`}
                  >
                    السورة التالية تلقائيًا
                  </button>
                  <button
                    type="button"
                    onClick={() => setContinuousMode((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 cursor-pointer ${
                      continuousMode
                        ? 'bg-[#8A6721] text-white border-[#8A6721]'
                        : 'border-[#0B2442]/20 dark:border-white/20'
                    }`}
                  >
                    <InfinityIcon className="w-3.5 h-3.5" />
                    <span>استماع متواصل</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <Volume2 className="w-4 h-4 opacity-70" />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    aria-label="مستوى الصوت"
                    className="w-24 accent-[#0B2442]"
                  />
                </div>
              </div>

              {/* Navigation & Offline Download */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#0B2442]/10 dark:border-white/10">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setStep('surah')}
                    className="px-3 py-1.5 rounded-lg border border-[#0B2442]/20 dark:border-white/20 text-xs cursor-pointer"
                  >
                    تغيير السورة
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep('reciter')}
                    className="px-3 py-1.5 rounded-lg border border-[#0B2442]/20 dark:border-white/20 text-xs cursor-pointer"
                  >
                    تغيير القارئ
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={downloading || isDownloaded}
                  className="px-3.5 py-2 rounded-xl border border-[#E6C677] text-[#8A6721] dark:text-[#E6C677] text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-65"
                >
                  {downloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isDownloaded ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {isSpecialLocalFatihah
                      ? 'محفوظة بالتطبيق'
                      : isDownloaded
                      ? 'محمّلة دون إنترنت'
                      : downloading
                      ? 'جارٍ التنزيل...'
                      : 'تنزيل دون إنترنت'}
                  </span>
                </button>
              </div>

              {(downloading || dlProgress > 0) && (
                <div className="w-full h-2 rounded-full bg-[#0B2442]/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-l from-[#E6C677] to-[#0B2442] transition-all duration-200"
                    style={{ width: `${dlProgress}%` }}
                  />
                </div>
              )}
              {dlMessage && (
                <p className="text-xs text-[#0B2442] dark:text-[#E6C677] font-medium">{dlMessage}</p>
              )}

              {/* Compact Verified Style Note */}
              <div className="rounded-xl p-3 bg-[#F4F6FA] dark:bg-[#040F1E]/70 border border-[#E6C677]/25 text-xs space-y-1">
                <p className="font-bold text-[#0B2442] dark:text-[#F3D992] flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[#E6C677]" />
                  <span>{reciter.styleCharacter || reciter.verifiedMaqamNotes}</span>
                </p>
                <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
                  المصدر الصوتي الموثق: {reciter.sourceLabel || 'MP3Quran'} · {reciter.audioQuality || 'MP3 نقي'} · الرواية: {reciter.riwayah}.
                </p>
              </div>
            </div>
          </div>

          {/* Manage Downloaded Recitations */}
          {downloads.length > 0 && (
            <div className="rounded-2xl p-5 bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 space-y-3">
              <h3 className="text-base font-display font-bold">
                التلاوات المحمّلة على جهازك ({downloads.length})
              </h3>
              <div className="divide-y divide-[#0B2442]/10 dark:divide-white/10">
                {downloads.map((d) => (
                  <div key={d.key} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedReciterId(d.reciterId);
                        setSelectedSurah(d.surahNumber);
                      }}
                      className="text-right cursor-pointer hover:underline"
                    >
                      <span className="font-semibold">سورة {d.surahName}</span>
                      <span className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] block">
                        {d.reciterName} · {formatBytes(d.sizeBytes)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDownload(d)}
                      aria-label="حذف التنزيل"
                      className="p-2 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
