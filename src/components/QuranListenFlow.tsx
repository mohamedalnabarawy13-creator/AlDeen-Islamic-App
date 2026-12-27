import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Infinity as InfinityIcon,
  Loader2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {
  getSurahAudioUrl,
  getSurahMeta,
  MAQAMAT,
  RECITERS,
  RIWAYAT_LIST,
  SURAHS,
} from '../data/quranMeta';
import {
  downloadSurahAudio,
  formatBytes,
  getOfflineAudioObjectUrl,
  removeDownloadedAudio,
  storage,
} from '../services/storage';
import { DownloadedSurah, UserSettings } from '../types/app';
import { APP_ASSETS } from '../data/assets';
import { ResilientImage } from './CommonUI';

interface QuranListenFlowProps {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  initialSurah?: number;
  onCloseToQuran: () => void;
}

export function QuranListenFlow({
  settings,
  onUpdateSettings,
  initialSurah = 1,
  onCloseToQuran,
}: QuranListenFlowProps) {
  // Exact 4-page sequential flow required by user specification:
  // 1: Choose Surah -> 2: Choose Reciter -> 3: Choose Maqam -> 4: Listen Player
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedSurah, setSelectedSurah] = useState(initialSurah);
  const [selectedReciterId, setSelectedReciterId] = useState(settings.defaultReciterId || 'minshawi');
  const [selectedMaqamId, setSelectedMaqamId] = useState(settings.defaultMaqamId || 'nahawand');

  const [surahQuery, setSurahQuery] = useState('');
  const [reciterQuery, setReciterQuery] = useState('');
  const [reciterRegion, setReciterRegion] = useState<'all' | 'egypt' | 'saudi' | 'arab'>('all');
  const [riwayahFilter, setRiwayahFilter] = useState<string>('all');

  // Audio player state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [autoNext, setAutoNext] = useState(true);
  const [repeatSurah, setRepeatSurah] = useState(false);
  const [continuousMode, setContinuousMode] = useState(false);
  const [audioError, setAudioError] = useState('');
  const [isOfflineSource, setIsOfflineSource] = useState(false);

  // Offline downloads
  const [downloads, setDownloads] = useState<DownloadedSurah[]>(() => storage.getDownloads());
  const [downloading, setDownloading] = useState(false);
  const [dlMessage, setDlMessage] = useState('');

  const surah = getSurahMeta(selectedSurah);
  const reciter = RECITERS.find((r) => r.id === selectedReciterId) || RECITERS[0];
  const maqam = MAQAMAT.find((m) => m.id === selectedMaqamId) || MAQAMAT[0];
  const streamUrl = getSurahAudioUrl(reciter.baseUrl, surah.number);
  const dlKey = `${reciter.id}_${surah.number}`;
  const isDownloaded = downloads.some((d) => d.key === dlKey);

  // Load real audio when entering step 4 or changing surah/reciter
  useEffect(() => {
    if (step !== 4) return;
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

    setup();
    return () => {
      cancelled = true;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [step, selectedSurah, selectedReciterId, streamUrl]);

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
      el.play().then(() => setIsPlaying(true)).catch(() => setAudioError('تعذر بدء التشغيل.'));
    }
  };

  const handleEnded = () => {
    if (repeatSurah) return;
    if ((autoNext || continuousMode) && selectedSurah < 114) {
      setSelectedSurah((s) => s + 1);
    } else if (continuousMode && selectedSurah === 114) {
      setSelectedSurah(1);
    } else {
      setIsPlaying(false);
    }
  };

  const handleDownload = async () => {
    setDlMessage('');
    if (!navigator.onLine) {
      setDlMessage('التنزيل يحتاج اتصالًا بالإنترنت.');
      return;
    }
    setDownloading(true);
    try {
      const rec = await downloadSurahAudio(streamUrl, {
        key: dlKey,
        reciterId: reciter.id,
        reciterName: reciter.name,
        surahNumber: surah.number,
        surahName: surah.name,
        url: streamUrl,
      });
      setDownloads(storage.getDownloads());
      setDlMessage(`تم التنزيل بنجاح (${formatBytes(rec.sizeBytes)}) للاستماع دون إنترنت.`);
    } catch (e) {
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
          setAudioError('تعذر تشغيل التلاوة حاليًا من الخادم، تحقق من الاتصال أو جرّب قارئًا آخر.');
        }}
      />

      {/* Top Step Bar */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#064E3B]/10 dark:border-white/10">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold">
            {step === 1 && '١. اختيار السورة'}
            {step === 2 && '٢. اختيار القارئ'}
            {step === 3 && '٣. اختيار المقام'}
            {step === 4 && '٤. الاستماع للقرآن الكريم'}
          </h1>
          <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
            الخطوة {step} من 4 · الاستماع الكامل للقرآن
          </p>
        </div>

        {/* Red X close button required on Step 4 top-right (in RTL top-left/edge visually; let's render crisp red X!) */}
        <button
          type="button"
          onClick={() => {
            audioRef.current?.pause();
            onCloseToQuran();
          }}
          aria-label="إغلاق والعودة للمصحف"
          className="min-h-[42px] min-w-[42px] rounded-xl bg-red-600 text-white hover:bg-red-700 flex items-center justify-center cursor-pointer transition-colors"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Step 1: Choose Surah */}
      {step === 1 && (
        <div className="space-y-4">
          <input
            type="text"
            value={surahQuery}
            onChange={(e) => setSurahQuery(e.target.value)}
            placeholder="ابحث عن السورة بالاسم أو الرقم..."
            className="w-full rounded-xl border border-[#064E3B]/20 dark:border-white/20 bg-white dark:bg-[#0F231C] px-4 py-3 text-sm"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {SURAHS.filter(
              (s) => s.name.includes(surahQuery) || String(s.number).includes(surahQuery)
            ).map((s) => {
              const active = s.number === selectedSurah;
              return (
                <button
                  key={s.number}
                  type="button"
                  onClick={() => {
                    setSelectedSurah(s.number);
                    setStep(2);
                  }}
                  className={`p-3.5 rounded-xl border text-right flex items-center justify-between cursor-pointer transition-colors ${
                    active
                      ? 'border-[#064E3B] bg-[#064E3B]/10 dark:border-[#C5A059] dark:bg-[#C5A059]/15'
                      : 'border-[#064E3B]/12 dark:border-white/12 bg-white dark:bg-[#0F231C] hover:border-[#064E3B]/40'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 rounded-lg bg-[#064E3B]/10 dark:bg-[#C5A059]/15 text-[#064E3B] dark:text-[#DFC389] flex items-center justify-center text-xs font-semibold tabular-nums">
                      {s.number}
                    </span>
                    <div>
                      <p className="text-sm font-semibold">سورة {s.name}</p>
                      <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                        {s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} · {s.ayahCount} آية
                      </p>
                    </div>
                  </div>
                  <ArrowLeft className="w-4 h-4 opacity-50" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Step 2: Choose Reciter */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={reciterQuery}
              onChange={(e) => setReciterQuery(e.target.value)}
              placeholder="ابحث باسم القارئ..."
              className="flex-1 rounded-xl border border-[#064E3B]/20 dark:border-white/20 bg-white dark:bg-[#0F231C] px-4 py-2.5 text-sm"
            />
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#064E3B]/8 dark:bg-white/10">
              {(
                [
                  ['all', 'الكل'],
                  ['egypt', 'مصريون'],
                  ['saudi', 'سعوديون'],
                  ['arab', 'العرب'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setReciterRegion(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs cursor-pointer ${
                    reciterRegion === key
                      ? 'bg-white dark:bg-[#064E3B] text-[#064E3B] dark:text-white font-medium shadow-sm'
                      : 'text-[#4A5E56] dark:text-[#BFD0C9]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'كل الروايات'],
                ['حفص عن عاصم', 'حفص عن عاصم'],
                ['ورش عن نافع', 'ورش عن نافع'],
                ['قالون عن نافع', 'قالون عن نافع'],
                ['الدوري عن أبي عمرو', 'الدوري عن أبي عمرو'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setRiwayahFilter(val)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
                  riwayahFilter === val
                    ? 'bg-[#064E3B] text-[#F0D58B] border-[#064E3B]'
                    : 'border-[#064E3B]/15 dark:border-white/15 bg-white dark:bg-[#0F231C]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {RECITERS.filter(
              (r) =>
                (reciterRegion === 'all' || r.region === reciterRegion) &&
                (riwayahFilter === 'all' || r.riwayah === riwayahFilter) &&
                (r.name.includes(reciterQuery) || r.riwayah.includes(reciterQuery) || r.style.includes(reciterQuery))
            ).map((r) => {
              const active = r.id === selectedReciterId;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setSelectedReciterId(r.id);
                    onUpdateSettings({ defaultReciterId: r.id });
                    setStep(3);
                  }}
                  className={`p-4 rounded-xl border text-right space-y-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'border-[#064E3B] bg-[#064E3B]/10 dark:border-[#C5A059] dark:bg-[#C5A059]/15'
                      : 'border-[#064E3B]/12 dark:border-white/12 bg-white dark:bg-[#0F231C] hover:border-[#064E3B]/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-bold">{r.name}</p>
                    <span className="text-xs text-[#8A6721] dark:text-[#DFC389]">
                      {r.regionLabel} · {r.style}
                    </span>
                  </div>
                  <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                    الرواية: {r.riwayah}
                  </p>
                  <p className="text-xs text-[#4A5E56] dark:text-[#A3B6AE] leading-5">
                    {r.verifiedMaqamNotes}
                  </p>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setStep(1)}
            className="min-h-[42px] px-4 rounded-xl border border-[#064E3B]/20 dark:border-white/20 text-sm flex items-center gap-2 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة لاختيار السورة</span>
          </button>
        </div>
      )}

      {/* Step 3: Choose Maqam (clearly separate from Riwayat!) */}
      {step === 3 && (
        <div className="space-y-5">
          <div className="rounded-xl p-4 bg-[#F6F0E1] dark:bg-[#152820] border border-[#C5A059]/35 text-xs sm:text-sm leading-7 text-[#2A3F37] dark:text-[#D1DDD8]">
            <strong>توضيح مهم حول المقامات والروايات:</strong> المقامات الصوتية (مثل النهاوند والبيات والرست) تصف الطابع النغمي للأداء، وتختلف تمامًا عن الروايات القرآنية (مثل حفص وشعبة وورش). لا نعدّل أي تسجيل صوتي أو ننسب مقامًا واحدًا لتلاوة غير مفهرسة.
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {MAQAMAT.map((m) => {
              const active = m.id === selectedMaqamId;
              const isNahawand = m.id === 'nahawand';
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedMaqamId(m.id);
                    onUpdateSettings({ defaultMaqamId: m.id });
                    setStep(4);
                  }}
                  className={`p-4 rounded-xl border text-right space-y-2 cursor-pointer transition-colors ${
                    active || isNahawand
                      ? 'border-[#C5A059] bg-[#F6F0E1]/60 dark:bg-[#1A2D25]'
                      : 'border-[#064E3B]/12 dark:border-white/12 bg-white dark:bg-[#0F231C]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-display font-bold">
                      مقام {m.name} {isNahawand ? '· اختيار مفضل' : ''}
                    </h3>
                    <span className="text-xs text-[#8A6721] dark:text-[#DFC389]">{m.mood}</span>
                  </div>
                  <p className="text-xs text-[#3C5149] dark:text-[#BACBC4] leading-6">{m.description}</p>
                  <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
                    من أعلامه: {m.famousReciters}
                  </p>
                  <p className="text-[11px] text-[#8A6721] dark:text-[#DFC389] leading-5">
                    {m.availabilityNote}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl p-4 bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10">
            <p className="text-xs font-semibold mb-2">الروايات القرآنية (مستقلة عن المقامات):</p>
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#4A5E56] dark:text-[#A3B6AE]">
              {RIWAYAT_LIST.map((rv) => (
                <span key={rv.id}>
                  <strong>{rv.name}</strong> — {rv.status}
                </span>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setStep(2)}
            className="min-h-[42px] px-4 rounded-xl border border-[#064E3B]/20 dark:border-white/20 text-sm flex items-center gap-2 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة لاختيار القارئ</span>
          </button>
        </div>
      )}

      {/* Step 4: Elegant Audio Player */}
      {step === 4 && (
        <div className="space-y-5 max-w-3xl mx-auto">
          <div className="overflow-hidden rounded-2xl border border-[#C5A059]/30 bg-white dark:bg-[#0F231C]">
            <div className="relative h-44 sm:h-52">
              <ResilientImage
                src={APP_ASSETS.quranBanner}
                alt="مصحف مفتوح للاستماع"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#04281E]/95 via-[#04281E]/55 to-transparent flex flex-col justify-end p-5 text-white">
                <p className="text-xs text-[#DFC389]">
                  سورة رقم {surah.number} · {surah.ayahCount} آية · {isOfflineSource ? 'تعمل من الجهاز دون إنترنت' : 'بث مباشر من المصحف المرتل'}
                </p>
                <h2 className="text-2xl sm:text-3xl font-display font-bold mt-1">
                  سورة {surah.name}
                </h2>
                <p className="text-sm text-white/85">
                  {reciter.name} · المقام المختار: {maqam.name} (الرواية: {reciter.riwayah})
                </p>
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
                  className="w-full accent-[#064E3B] cursor-pointer"
                />
                <div className="flex justify-between text-xs text-[#5B6F67] dark:text-[#9CB0A7] tabular-nums">
                  <span>{formatTime(currentTime)}</span>
                  <span>{formatTime(duration)}</span>
                </div>
              </div>

              {/* Primary Playback Controls */}
              <div className="flex items-center justify-center gap-4">
                <button
                  type="button"
                  onClick={() => setSelectedSurah((s) => Math.max(1, s - 1))}
                  disabled={selectedSurah <= 1}
                  aria-label="السورة السابقة"
                  className="min-h-[46px] min-w-[46px] rounded-full border border-[#064E3B]/20 dark:border-white/20 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <SkipForward className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
                  className="w-16 h-16 rounded-full bg-[#064E3B] text-white hover:bg-[#043326] flex items-center justify-center shadow-md cursor-pointer transition-transform active:scale-95"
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
                  onClick={() => setSelectedSurah((s) => Math.min(114, s + 1))}
                  disabled={selectedSurah >= 114}
                  aria-label="السورة التالية"
                  className="min-h-[46px] min-w-[46px] rounded-full border border-[#064E3B]/20 dark:border-white/20 flex items-center justify-center disabled:opacity-35 cursor-pointer"
                >
                  <SkipBack className="w-5 h-5" />
                </button>
              </div>

              {audioError && (
                <p className="text-xs text-center text-amber-700 dark:text-amber-400">{audioError}</p>
              )}

              {/* Modes & Volume */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#064E3B]/10 dark:border-white/10">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setRepeatSurah((v) => !v)}
                    className={`px-3 py-1.5 rounded-lg border text-xs flex items-center gap-1.5 cursor-pointer ${
                      repeatSurah
                        ? 'bg-[#064E3B] text-white border-[#064E3B]'
                        : 'border-[#064E3B]/20 dark:border-white/20'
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
                        ? 'bg-[#064E3B] text-white border-[#064E3B]'
                        : 'border-[#064E3B]/20 dark:border-white/20'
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
                        : 'border-[#064E3B]/20 dark:border-white/20'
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
                    className="w-24 accent-[#064E3B]"
                  />
                </div>
              </div>

              {/* Change Selection + Offline Download */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#064E3B]/10 dark:border-white/10">
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => setStep(1)} className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 dark:border-white/20 text-xs cursor-pointer">
                    تغيير السورة
                  </button>
                  <button type="button" onClick={() => setStep(2)} className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 dark:border-white/20 text-xs cursor-pointer">
                    تغيير القارئ
                  </button>
                  <button type="button" onClick={() => setStep(3)} className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 dark:border-white/20 text-xs cursor-pointer">
                    تغيير المقام
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={downloading || isDownloaded}
                  className="px-3.5 py-2 rounded-xl border border-[#C5A059] text-[#8A6721] dark:text-[#DFC389] text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-65"
                >
                  {downloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : isDownloaded ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{isDownloaded ? 'محمّلة دون إنترنت' : downloading ? 'جارٍ التنزيل...' : 'تنزيل للسماع دون إنترنت'}</span>
                </button>
              </div>
              {dlMessage && (
                <p className="text-xs text-[#064E3B] dark:text-[#DFC389]">{dlMessage}</p>
              )}
              <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
                ملاحظة علمية: التسجيل المعروض تلاوة كاملة أصلية من خوادم المصحف المرتل ({reciter.riwayah}). لا نُعدّل الملفات الصوتية اصطناعيًا.
              </p>
            </div>
          </div>

          {/* Manage Downloaded Recitations */}
          {downloads.length > 0 && (
            <div className="rounded-2xl p-5 bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 space-y-3">
              <h3 className="text-base font-display font-bold">التلاوات المحمّلة على جهازك ({downloads.length})</h3>
              <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10">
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
