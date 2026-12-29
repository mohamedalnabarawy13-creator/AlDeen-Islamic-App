import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Infinity as InfinityIcon,
  Loader2,
  Music,
  Pause,
  Play,
  Repeat,
  Shuffle,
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
  MAQAMAT,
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
import { DownloadedSurah, UserSettings } from '../types/app';
import { APP_ASSETS } from '../data/assets';
import { ResilientImage } from './CommonUI';

interface QuranListenFlowProps {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  initialSurah?: number;
  onCloseToQuran: () => void;
}

type RecitationMode = 'tarteel' | 'tajweed';
type FlowStep = 'surah' | 'mode' | 'reciter' | 'maqam' | 'player';

const LOCAL_MINSHAWI_FATIHAH_URL = '/audio/minshawi-fatihah-nahawand.mp3';

export function QuranListenFlow({
  settings,
  onUpdateSettings,
  initialSurah = 1,
  onCloseToQuran,
}: QuranListenFlowProps) {
  // Exact user-requested flow:
  // Surah -> Mode (الترتيل / التجويد) -> Reciter
  //   - Tarteel (fast prayer style) -> Player immediately (NO Maqamat)
  //   - Tajweed (slow reflective Mujawwad) -> ONLY this Sheikh's verified Maqamat -> Player
  const [step, setStep] = useState<FlowStep>('surah');
  const [selectedSurah, setSelectedSurah] = useState(initialSurah);
  const [recMode, setRecMode] = useState<RecitationMode>('tarteel');

  const tarteelReciters = useMemo(
    () => RECITERS.filter((r) => r.style === 'مرتل' && r.riwayah === 'حفص عن عاصم'),
    []
  );

  const tajweedReciters = useMemo(
    () => RECITERS.filter((r) => r.style.includes('مجود')),
    []
  );

  const activeRecitersList = recMode === 'tajweed' ? tajweedReciters : tarteelReciters;

  const [selectedReciterId, setSelectedReciterId] = useState(() => {
    const match = tarteelReciters.find((r) => r.id === settings.defaultReciterId);
    return match ? match.id : (tarteelReciters[0]?.id || 'minshawi');
  });

  const [selectedMaqamId, setSelectedMaqamId] = useState<string>(
    settings.defaultMaqamId || 'nahawand'
  );
  const [autoPickedMaqamName, setAutoPickedMaqamName] = useState<string>('');

  const [surahQuery, setSurahQuery] = useState('');
  const [reciterQuery, setReciterQuery] = useState('');
  const [reciterRegion, setReciterRegion] = useState<'all' | 'egypt' | 'saudi' | 'arab'>('all');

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

  const surah = getSurahMeta(selectedSurah);
  const reciter =
    activeRecitersList.find((r) => r.id === selectedReciterId) || activeRecitersList[0];

  // Strictly ONLY the selected Sheikh's verified signature Maqamat (NO Rast for Al-Minshawi!)
  const sheikhMaqamat = useMemo(() => {
    const tags = reciter?.maqamTags || [];
    return tags
      .map((id) => MAQAMAT.find((m) => m.id === id))
      .filter((m): m is NonNullable<typeof m> => Boolean(m));
  }, [reciter]);

  const activeMaqam =
    sheikhMaqamat.find((m) => m.id === selectedMaqamId) || sheikhMaqamat[0] || MAQAMAT[0];

  const handlePickBestMaqam = (openPlayer = false) => {
    if (!sheikhMaqamat.length) return;
    const pool = sheikhMaqamat.length > 1
      ? sheikhMaqamat.filter((m) => m.id !== activeMaqam?.id)
      : sheikhMaqamat;
    const chosen = pool[Math.floor(Math.random() * pool.length)] || sheikhMaqamat[0];
    setSelectedMaqamId(chosen.id);
    onUpdateSettings({ defaultMaqamId: chosen.id });
    setAutoPickedMaqamName(chosen.name);
    if (openPlayer) setStep('player');
  };

  // Use the exact attached video audio for Surah Al-Fatihah · Tajweed · Minshawi · Nahawand!
  const isSpecialLocalFatihah =
    recMode === 'tajweed' &&
    surah.number === 1 &&
    reciter.id === 'minshawi-mojawad' &&
    activeMaqam?.id === 'nahawand';

  const streamUrl = isSpecialLocalFatihah
    ? LOCAL_MINSHAWI_FATIHAH_URL
    : getSurahAudioUrl(reciter.baseUrl, surah.number);

  const dlKey = isSpecialLocalFatihah
    ? 'minshawi-mojawad_1_nahawand'
    : `${reciter.id}_${surah.number}`;
  const isDownloaded =
    isSpecialLocalFatihah || downloads.some((d) => d.key === dlKey);

  // Ensure selectedReciterId belongs to the chosen mode
  const handleSelectMode = (mode: RecitationMode) => {
    setRecMode(mode);
    const list = mode === 'tajweed' ? tajweedReciters : tarteelReciters;
    if (!list.some((r) => r.id === selectedReciterId)) {
      const nextR = mode === 'tajweed'
        ? list.find((r) => r.id === 'minshawi-mojawad') || list[0]
        : list.find((r) => r.id === settings.defaultReciterId) || list[0];
      if (nextR) setSelectedReciterId(nextR.id);
    }
    setReciterRegion('all');
    setReciterQuery('');
    setStep('reciter');
  };

  // Load real audio immediately when entering Player or switching Surah / Reciter / Mode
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

    setup();
    return () => {
      cancelled = true;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [step, selectedSurah, selectedReciterId, recMode, selectedMaqamId, streamUrl, isSpecialLocalFatihah]);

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
        .catch(() => setAudioError('تعذر بدء التشغيل.'));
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
      setDlMessage(`تم التنزيل كاملًا بنجاح (${formatBytes(rec.sizeBytes)}) ويمكنك سماعها دون إنترنت.`);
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

  const stepNumber =
    step === 'surah'
      ? 1
      : step === 'mode'
      ? 2
      : step === 'reciter'
      ? 3
      : step === 'maqam'
      ? 4
      : recMode === 'tajweed'
      ? 5
      : 4;
  const totalSteps = recMode === 'tajweed' ? 5 : 4;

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
          setAudioError('تعذر تشغيل التلاوة حاليًا من الخادم، تحقق من الاتصال أو جرّب شيخًا آخر.');
        }}
      />

      {/* Top Step Bar with crisp Red X exit */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#064E3B]/10 dark:border-white/10">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold">
            {step === 'surah' && 'اختيار السورة'}
            {step === 'mode' && 'اختيار أسلوب التلاوة'}
            {step === 'reciter' &&
              (recMode === 'tajweed' ? 'اختيار الشيخ المجوّد' : 'اختيار الشيخ المرتّل')}
            {step === 'maqam' && 'اختيار مقام الشيخ'}
            {step === 'player' &&
              (recMode === 'tajweed' ? 'الاستماع للتجويد والمقام' : 'الاستماع للترتيل')}
          </h1>
          <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
            الخطوة {stepNumber} من {totalSteps} · {recMode === 'tajweed' ? 'التجويد البطيء بالمقامات' : 'الترتيل السريع'}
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

      {/* Step 1: Choose Surah */}
      {step === 'surah' && (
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
                    setStep('mode');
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

      {/* Step 2: Choose Style — ONLY Two Clear Options: الترتيل vs التجويد */}
      {step === 'mode' && (
        <div className="space-y-4 max-w-2xl mx-auto pt-2">
          <div className="rounded-xl p-3.5 bg-[#F6F0E1] dark:bg-[#152820] border border-[#C5A059]/35 text-xs sm:text-sm text-[#2A3F37] dark:text-[#D1DDD8]">
            سورة <strong>{surah.name}</strong> — اختر أسلوب القراءة الذي تفضّله الآن:
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Option 1: الترتيل */}
            <button
              type="button"
              onClick={() => handleSelectMode('tarteel')}
              className="group p-6 rounded-3xl border-2 border-[#064E3B]/20 dark:border-white/15 bg-white dark:bg-[#0F231C] hover:border-[#064E3B] text-right space-y-4 cursor-pointer transition-all shadow-sm"
            >
              <span className="w-14 h-14 rounded-2xl bg-[#064E3B] text-[#F0D58B] flex items-center justify-center shadow">
                <Zap className="w-7 h-7" />
              </span>
              <div className="space-y-1.5">
                <h2 className="text-2xl font-display font-bold text-[#064E3B] dark:text-[#F5DE9E]">
                  الترتيل
                </h2>
                <p className="text-xs sm:text-sm text-[#4A5E56] dark:text-[#A3B6AE] leading-6">
                  قراءة سريعة متوازنة مثل قراءة الصلاة والورد اليومي. تختار الشيخ وتبدأ التلاوة فورًا دون مقامات.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#064E3B] dark:text-[#F0D58B]">
                <span>اختيار القارئ والتشغيل فورًا</span>
                <ArrowLeft className="w-4 h-4" />
              </span>
            </button>

            {/* Option 2: التجويد */}
            <button
              type="button"
              onClick={() => handleSelectMode('tajweed')}
              className="group p-6 rounded-3xl border-2 border-[#C5A059]/60 bg-gradient-to-br from-[#04281E] via-[#064333] to-[#04281E] hover:border-[#F0D58B] text-white text-right space-y-4 cursor-pointer transition-all shadow-md"
            >
              <span className="w-14 h-14 rounded-2xl bg-[#F0D58B] text-[#05231B] flex items-center justify-center shadow">
                <Sparkles className="w-7 h-7" />
              </span>
              <div className="space-y-1.5">
                <h2 className="text-2xl font-display font-bold text-[#F5DE9E]">
                  التجويد
                </h2>
                <p className="text-xs sm:text-sm text-white/85 leading-6">
                  قراءة بطيئة خاشعة بالتدبّر والمقامات الأصلية. تختار الشيخ ثم مقاماته الموثّقة الخاصة به فقط.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F0D58B]">
                <span>اختيار القارئ المجوّد ومقامه</span>
                <ArrowLeft className="w-4 h-4" />
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setStep('surah')}
            className="min-h-[42px] px-4 rounded-xl border border-[#064E3B]/20 dark:border-white/20 text-sm flex items-center gap-2 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة لاختيار السورة</span>
          </button>
        </div>
      )}

      {/* Step 3: Choose Reciter (Murattal for Tarteel, Mujawwad for Tajweed) */}
      {step === 'reciter' && (
        <div className="space-y-4">
          <div className="rounded-xl p-3.5 bg-[#F6F0E1] dark:bg-[#152820] border border-[#C5A059]/35 text-xs sm:text-sm text-[#2A3F37] dark:text-[#D1DDD8]">
            {recMode === 'tajweed' ? (
              <>
                اختر الشيخ <strong>المجوّد</strong> لسماع <strong>سورة {surah.name}</strong>، ثم ستظهر لك <strong>مقامات هذا الشيخ فقط</strong>.
              </>
            ) : (
              <>
                اختر الشيخ لتبدأ تلاوة <strong>سورة {surah.name}</strong> المرتلة مباشرةً.
              </>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={reciterQuery}
              onChange={(e) => setReciterQuery(e.target.value)}
              placeholder="ابحث باسم الشيخ..."
              className="flex-1 rounded-xl border border-[#064E3B]/20 dark:border-white/20 bg-white dark:bg-[#0F231C] px-4 py-2.5 text-sm"
            />
            {recMode === 'tarteel' && (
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
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeRecitersList
              .filter(
                (r) =>
                  (recMode === 'tajweed' || reciterRegion === 'all' || r.region === reciterRegion) &&
                  r.name.includes(reciterQuery)
              )
              .map((r) => {
                const active = r.id === selectedReciterId;
                const tags = (r.maqamTags || [])
                  .map((id) => MAQAMAT.find((m) => m.id === id)?.name)
                  .filter(Boolean);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => {
                      setSelectedReciterId(r.id);
                      setAutoPickedMaqamName('');
                      if (recMode === 'tarteel') {
                        onUpdateSettings({ defaultReciterId: r.id });
                        setStep('player');
                      } else {
                        const firstTag = r.maqamTags?.[0] || 'nahawand';
                        setSelectedMaqamId(firstTag);
                        setStep('maqam');
                      }
                    }}
                    className={`p-4 rounded-2xl border text-right flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                      active
                        ? 'border-[#064E3B] bg-[#064E3B]/10 dark:border-[#C5A059] dark:bg-[#C5A059]/15'
                        : 'border-[#064E3B]/12 dark:border-white/12 bg-white dark:bg-[#0F231C] hover:border-[#C5A059]'
                    }`}
                  >
                    <div className="space-y-1">
                      <p className="text-sm sm:text-base font-bold">{r.name}</p>
                      <p className="text-xs text-[#8A6721] dark:text-[#DFC389]">
                        {recMode === 'tajweed'
                          ? `${r.regionLabel} · مقامات: ${tags.join(' · ')}`
                          : `${r.regionLabel} · تلاوة مرتلة سريعة`}
                      </p>
                    </div>
                    <span className="w-10 h-10 rounded-full bg-[#064E3B]/10 dark:bg-[#C5A059]/15 text-[#064E3B] dark:text-[#F5DE9E] flex items-center justify-center shrink-0">
                      {recMode === 'tajweed' ? (
                        <Music className="w-4 h-4" />
                      ) : (
                        <Play className="w-4 h-4 fill-current -mr-0.5" />
                      )}
                    </span>
                  </button>
                );
              })}
          </div>

          <button
            type="button"
            onClick={() => setStep('mode')}
            className="min-h-[42px] px-4 rounded-xl border border-[#064E3B]/20 dark:border-white/20 text-sm flex items-center gap-2 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>تغيير الأسلوب (ترتيل / تجويد)</span>
          </button>
        </div>
      )}

      {/* Step 4 (Tajweed Only): ONLY Selected Sheikh's Verified Maqamat */}
      {step === 'maqam' && (
        <div className="space-y-4 max-w-3xl mx-auto">
          <div className="rounded-2xl p-4 bg-gradient-to-l from-[#04281E] to-[#064E3B] border border-[#C5A059]/45 text-white space-y-1">
            <p className="text-xs text-[#F0D58B] font-semibold">
              المقامات الأصلية الموثّقة لهذا الشيخ فقط
            </p>
            <p className="text-base sm:text-lg font-display font-bold">{reciter.name}</p>
            <p className="text-xs text-white/80">{reciter.verifiedMaqamNotes}</p>
          </div>

          {/* Smart Auto/Best Maqam Picker for users unfamiliar with Maqamat */}
          <div className="rounded-2xl p-4 sm:p-5 bg-gradient-to-l from-[#FBF6E8] to-[#F4E9CC] dark:from-[#162C22] dark:to-[#10211A] border-2 border-[#C5A059]/70 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm sm:text-base font-display font-bold text-[#064E3B] dark:text-[#F5DE9E] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#B68D37] dark:text-[#F0D58B]" />
                  <span>محتار بين المقامات؟ اختر لي أفضل مقام تلقائيًا</span>
                </p>
                <p className="text-xs text-[#4A5E56] dark:text-[#BACBC4]">
                  نختار لك مقامًا جميلًا من مقامات {reciter.name} الموثّقة فقط، ويمكنك تغييره في أي وقت.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handlePickBestMaqam(false)}
                className="min-h-[44px] px-4 rounded-xl bg-[#064E3B] text-[#F5DE9E] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer shadow hover:brightness-110 transition-all"
              >
                <Shuffle className="w-4 h-4" />
                <span>{autoPickedMaqamName ? 'غيّر لمقام آخر' : 'اختيار أفضل مقام'}</span>
              </button>
            </div>

            {autoPickedMaqamName && activeMaqam && (
              <div className="pt-3 border-t border-[#C5A059]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-[#064E3B] dark:text-[#F5DE9E]">
                    تم اختيار لك مقام {autoPickedMaqamName}
                  </p>
                  <p className="text-xs text-[#4A5E56] dark:text-[#A3B6AE]">
                    {activeMaqam.mood} — {activeMaqam.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('player')}
                  className="min-h-[42px] px-4 rounded-xl bg-[#C5A059] text-[#05231B] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shrink-0 cursor-pointer hover:brightness-105"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>تشغيل بهذا المقام</span>
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {sheikhMaqamat.map((m) => {
              const isSelected = m.id === activeMaqam?.id;
              const isSignatureLocal =
                surah.number === 1 &&
                reciter.id === 'minshawi-mojawad' &&
                m.id === 'nahawand';
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedMaqamId(m.id);
                    setAutoPickedMaqamName('');
                    onUpdateSettings({ defaultMaqamId: m.id });
                    setStep('player');
                  }}
                  className={`p-5 rounded-2xl border-2 text-right space-y-2 cursor-pointer transition-all ${
                    isSelected
                      ? 'border-[#C5A059] bg-[#FBF6E8] dark:bg-[#172C23]'
                      : 'border-[#064E3B]/15 dark:border-white/15 bg-white dark:bg-[#0F231C] hover:border-[#C5A059]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xl font-display font-bold text-[#064E3B] dark:text-[#F5DE9E]">
                      مقام {m.name}
                    </h2>
                    {isSignatureLocal && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-[#064E3B] text-[#F0D58B]">
                        محفوظ بجودة عالية
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-[#8A6721] dark:text-[#DFC389]">
                    {m.mood}
                  </p>
                  <p className="text-xs text-[#4A5E56] dark:text-[#A3B6AE] leading-6">
                    {m.description}
                  </p>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setStep('reciter')}
            className="min-h-[42px] px-4 rounded-xl border border-[#064E3B]/20 dark:border-white/20 text-sm flex items-center gap-2 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة لاختيار الشيخ</span>
          </button>
        </div>
      )}

      {/* Player Step: Immediate Audio Playback */}
      {step === 'player' && (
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
                  سورة {surah.number} · {surah.ayahCount} آية ·{' '}
                  {recMode === 'tajweed'
                    ? `تجويد بمقام ${activeMaqam?.name || ''}`
                    : 'ترتيل متقن'}{' '}
                  · {isOfflineSource ? 'تعمل من الجهاز دون إنترنت' : 'بث مباشر'}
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

              {autoPickedMaqamName && recMode === 'tajweed' && activeMaqam && (
                <div className="rounded-xl px-4 py-2.5 bg-[#F6F0E1] dark:bg-[#162C22] border border-[#C5A059]/60 text-xs sm:text-sm text-[#064E3B] dark:text-[#F5DE9E] font-bold text-center">
                  تم اختيار لك مقام {autoPickedMaqamName} ({activeMaqam.mood})
                </div>
              )}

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
                  <button
                    type="button"
                    onClick={() => setStep('surah')}
                    className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 dark:border-white/20 text-xs cursor-pointer"
                  >
                    تغيير السورة
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep('mode')}
                    className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 dark:border-white/20 text-xs cursor-pointer"
                  >
                    ترتيل / تجويد
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep('reciter')}
                    className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 dark:border-white/20 text-xs cursor-pointer"
                  >
                    تغيير الشيخ
                  </button>
                  {recMode === 'tajweed' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setStep('maqam')}
                        className="px-3 py-1.5 rounded-lg border border-[#C5A059] text-[#8A6721] dark:text-[#DFC389] text-xs cursor-pointer"
                      >
                        تغيير المقام
                      </button>
                      {sheikhMaqamat.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handlePickBestMaqam(false)}
                          className="px-3 py-1.5 rounded-lg bg-[#064E3B]/10 dark:bg-[#C5A059]/15 border border-[#C5A059]/60 text-[#064E3B] dark:text-[#F5DE9E] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Shuffle className="w-3.5 h-3.5" />
                          <span>مقام عشوائي</span>
                        </button>
                      )}
                    </>
                  )}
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
                <div className="w-full h-2 rounded-full bg-[#064E3B]/10 dark:bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-l from-[#C5A059] to-[#064E3B] transition-all duration-200"
                    style={{ width: `${dlProgress}%` }}
                  />
                </div>
              )}
              {dlMessage && (
                <p className="text-xs text-[#064E3B] dark:text-[#DFC389] font-medium">{dlMessage}</p>
              )}
              <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
                {isSpecialLocalFatihah
                  ? 'تلاوة خاشعة أصلية لسورة الفاتحة مجودة بصوت الشيخ محمد صديق المنشاوي بمقام النهاوند — محفوظة داخل التطبيق وتعمل فورًا دون إنترنت.'
                  : recMode === 'tajweed'
                  ? `تلاوة مجودة أصلية بصوت ${reciter.name} (مقام ${activeMaqam?.name || ''}).`
                  : `تلاوة كاملة أصلية مرتّلة بصوت ${reciter.name}.`}
              </p>
            </div>
          </div>

          {/* Manage Downloaded Recitations */}
          {downloads.length > 0 && (
            <div className="rounded-2xl p-5 bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 space-y-3">
              <h3 className="text-base font-display font-bold">
                التلاوات المحمّلة على جهازك ({downloads.length})
              </h3>
              <div className="divide-y divide-[#064E3B]/10 dark:divide-white/10">
                {downloads.map((d) => (
                  <div key={d.key} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                    <button
                      type="button"
                      onClick={() => {
                        const isMoj = d.reciterId.includes('mojawad') || d.reciterId === 'rifai';
                        setRecMode(isMoj ? 'tajweed' : 'tarteel');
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
