import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  MoonStar,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ADHAN_SPEECH_TEXT,
  ADHAN_STYLE,
  playAdhanBellFallback,
  SALAWAT_STYLE,
  speakInstant,
  speakRepeatedNatural,
  stopSpeech,
} from '../services/fastSpeech';

/**
 * Full-screen mandatory Adhan alert overlay ("الله أكبر · الله أكبر").
 * Deliberately CANNOT be dismissed by clicking the backdrop or pressing Escape;
 * stays on top of all screens until the user taps "انتهيت" or "صليت".
 */
export function AdhanOverlay({
  open,
  prayerName,
  prayerTime,
  cityName,
  isPreview,
  onDismiss,
}: {
  open: boolean;
  prayerName: string;
  prayerTime: string;
  cityName: string;
  isPreview?: boolean;
  onDismiss: (reason: 'finished' | 'prayed') => void;
}) {
  const [audioMuted, setAudioMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);

  useEffect(() => {
    if (!open) {
      stopSpeech();
      setPlaying(false);
      setLoadingAudio(false);
      return;
    }

    // Play a respectful bell chime immediately so the user hears the Adhan right away,
    // then start the natural Gemini Adhan recitation ("اللهُ أَكْبَرُ، اللهُ أَكْبَرُ...")
    if (!audioMuted) {
      playAdhanBellFallback();
      const cancel = speakInstant(ADHAN_SPEECH_TEXT, {
        voice: 'Charon',
        style: ADHAN_STYLE,
        rate: 0.92,
        onLoading: (l) => setLoadingAudio(l),
        onStart: () => setPlaying(true),
        onEnd: () => setPlaying(false),
        onError: () => {
          setLoadingAudio(false);
          setPlaying(false);
        },
      });
      return () => {
        cancel();
      };
    }
    return undefined;
  }, [open, audioMuted]);

  if (!open) return null;

  const handleToggleMute = () => {
    const next = !audioMuted;
    setAudioMuted(next);
    if (next) {
      stopSpeech();
      setPlaying(false);
      setLoadingAudio(false);
    }
  };

  const handleAction = (reason: 'finished' | 'prayed') => {
    stopSpeech();
    onDismiss(reason);
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={`حان الآن وقت صلاة ${prayerName}`}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center p-5 sm:p-8 text-white select-none islamic-geo-bg"
      style={{
        background:
          'radial-gradient(circle at 50% 25%, #0D5C46 0%, #053326 48%, #021712 100%)',
      }}
    >
      {/* Top subtle audio toggle (still cannot close overlay!) */}
      <div className="absolute top-5 left-5 right-5 flex items-center justify-between max-w-xl mx-auto">
        <span className="text-xs font-medium text-[#E8CA7E]/90">
          {isPreview ? 'معاينة شاشة الأذان' : `توقيت ${cityName}`}
        </span>
        <button
          type="button"
          onClick={handleToggleMute}
          className="min-h-[40px] px-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-[#DFC389]/40 text-xs flex items-center gap-1.5 cursor-pointer"
        >
          {audioMuted ? (
            <>
              <VolumeX className="w-4 h-4 text-amber-200" />
              <span>صامت</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4 text-[#F5DE9E]" />
              <span>{loadingAudio ? 'جارٍ التشغيل...' : playing ? 'صوت الأذان يعمل' : 'إعادة الأذان'}</span>
            </>
          )}
        </button>
      </div>

      {/* Sanctuary Card */}
      <div className="w-full max-w-md text-center space-y-6">
        <div className="relative mx-auto w-28 h-28 flex items-center justify-center">
          <span className="absolute inset-0 rounded-full border-2 border-[#F0D58B]/40 animate-ping" />
          <span className="absolute inset-2 rounded-full border border-[#DFC389]/60" />
          <div className="w-20 h-20 rounded-full bg-gradient-to-b from-[#F5DE9E] to-[#C5A059] text-[#05231B] flex items-center justify-center shadow-[0_0_45px_rgba(240,213,139,0.4)]">
            <MoonStar className="w-10 h-10" />
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-sm sm:text-base font-medium text-[#DFC389]">
            حَانَ الآنَ مَوْعِدُ صَلَاةِ
          </p>
          <h1 className="text-4xl sm:text-5xl font-display font-bold text-white drop-shadow">
            {prayerName}
          </h1>
          <p className="text-lg sm:text-xl tabular-nums text-[#F5DE9E] font-semibold">
            {prayerTime}
          </p>
        </div>

        <div className="ornate-gold-divider text-[#DFC389] text-sm">✦</div>

        {/* Ornate Allahu Akbar Calligraphy */}
        <div className="rounded-3xl bg-black/25 border border-[#DFC389]/40 px-6 py-5 space-y-2 shadow-inner">
          <p className="font-quran text-3xl sm:text-4xl text-[#F5DE9E] leading-[2.3]">
            اللهُ أَكْبَرُ، اللهُ أَكْبَرُ
          </p>
          <p className="font-display text-base sm:text-lg text-white/90 leading-relaxed">
            أَشْهَدُ أَنْ لَا إِلٰهَ إِلَّا اللهُ · أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللهِ
          </p>
          <p className="text-xs text-[#DFC389]/85 pt-1">
            حَيَّ عَلَى الصَّلَاةِ · حَيَّ عَلَى الْفَلَاحِ
          </p>
        </div>

        <p className="text-xs text-white/75 leading-6">
          تبقى شاشة الأذان مفتوحة حتى تضغط أحد الزرين بالأسفل لتأكيد سماعك أو أدائك للصلاة.
        </p>

        {/* Mandatory Dismiss Buttons */}
        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={() => handleAction('prayed')}
            className="min-h-[54px] rounded-2xl bg-gradient-to-l from-[#F5DE9E] to-[#C5A059] text-[#04231B] font-display font-bold text-lg flex items-center justify-center gap-2 shadow-xl cursor-pointer hover:brightness-105 active:scale-[0.98] transition-transform"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>صَلَّيْتُ</span>
          </button>
          <button
            type="button"
            onClick={() => handleAction('finished')}
            className="min-h-[54px] rounded-2xl bg-white/12 hover:bg-white/20 border-2 border-[#DFC389]/65 text-[#F5DE9E] font-display font-bold text-lg flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-transform"
          >
            <span>انتهيت</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Floating luxury Salawat & Dhikr Reminder card with natural cached Gemini voice.
 */
export function DhikrReminderBanner({
  open,
  phrase,
  repeats,
  onClose,
}: {
  open: boolean;
  phrase: string;
  repeats: number;
  onClose: () => void;
}) {
  const [cycle, setCycle] = useState(0);
  const [playing, setPlaying] = useState(false);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open || !phrase.trim()) {
      setCycle(0);
      setPlaying(false);
      return;
    }

    let closeTimer: number | null = null;
    const safetyTimer = window.setTimeout(() => {
      stopSpeech();
      onCloseRef.current();
    }, Math.max(12000, Math.min(45000, repeats * 8000 + 6000)));

    setPlaying(true);
    const cancel = speakRepeatedNatural(phrase, repeats, {
      voice: 'Charon',
      style: SALAWAT_STYLE,
      gapMs: 650,
      onCycle: (c) => setCycle(c),
      onDone: () => {
        setPlaying(false);
        closeTimer = window.setTimeout(() => {
          onCloseRef.current();
        }, 1600);
      },
    });
    return () => {
      window.clearTimeout(safetyTimer);
      if (closeTimer !== null) window.clearTimeout(closeTimer);
      cancel();
    };
  }, [open, phrase, repeats]);

  if (!open) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[110] w-[calc(100%-1.5rem)] max-w-md ornate-emerald-card rounded-3xl p-4 sm:p-5 text-white shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#F0D58B]">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>تذكير بالذِّكر والصلاة على النبي ﷺ</span>
        </div>
        <button
          type="button"
          onClick={() => {
            stopSpeech();
            onClose();
          }}
          aria-label="إغلاق التذكير"
          className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="font-display text-xl sm:text-2xl font-bold text-[#F5DE9E] text-center py-3 leading-relaxed">
        {phrase}
      </p>

      <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#C5A059]/30">
        <span className="text-[11px] text-white/80 flex items-center gap-1.5 tabular-nums">
          <Volume2 className={`w-3.5 h-3.5 text-[#F0D58B] ${playing ? 'animate-pulse' : ''}`} />
          {playing
            ? `التكرار ${cycle} من ${repeats}`
            : `تم التذكير (${repeats} مرات) — سيختفي تلقائيًا`}
        </span>
        <span className="text-[11px] text-[#DFC389]/80">مرة واحدة كل مدة</span>
      </div>
    </div>
  );
}
