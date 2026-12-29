import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  MoonStar,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AdhanBackgroundId,
  AdhanVoiceId,
  getAdhanBackground,
  getAdhanVoice,
} from '../data/adhanConfig';
import {
  SALAWAT_STYLE,
  speakRepeatedNatural,
  stopSpeech,
} from '../services/fastSpeech';
import { getOfflineAudioObjectUrl } from '../services/storage';

/**
 * Full-screen mandatory Adhan alert overlay featuring a real human Muezzin recording
 * and the user's chosen sacred/nature background photo (Kaaba, Prophet's Mosque, lake, oasis).
 * Stays open until the user taps "صَلَّيْتُ" or "انتهيت".
 */
export function AdhanOverlay({
  open,
  prayerName,
  prayerTime,
  cityName,
  adhanVoiceId,
  adhanBackgroundId,
  isPreview,
  onDismiss,
}: {
  open: boolean;
  prayerName: string;
  prayerTime: string;
  cityName: string;
  adhanVoiceId?: AdhanVoiceId;
  adhanBackgroundId?: AdhanBackgroundId;
  isPreview?: boolean;
  onDismiss: (reason: 'finished' | 'prayed') => void;
}) {
  const [audioMuted, setAudioMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState('');
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const voice = getAdhanVoice(adhanVoiceId);
  const background = getAdhanBackground(adhanBackgroundId);

  useEffect(() => {
    if (!open) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setPlaying(false);
      setAudioError('');
      setAudioMuted(false);
      return;
    }

    if (audioMuted) {
      audioRef.current?.pause();
      setPlaying(false);
      return;
    }

    let cancelled = false;
    let objectUrlToRevoke: string | null = null;
    setAudioError('');

    const startRealAdhan = async () => {
      const el = audioRef.current;
      if (!el) return;
      try {
        const cached = await getOfflineAudioObjectUrl(voice.url);
        if (cancelled) {
          if (cached) URL.revokeObjectURL(cached);
          return;
        }
        if (cached) {
          objectUrlToRevoke = cached;
          el.src = cached;
        } else {
          el.src = voice.url;
        }
        el.currentTime = 0;
        el.volume = 1.0;
        await el.play();
        if (!cancelled) setPlaying(true);
      } catch {
        if (!cancelled) {
          setPlaying(false);
          setAudioError('اضغط زر «تشغيل الأذان» إذا أوقف المتصفح التشغيل التلقائي.');
        }
      }
    };

    startRealAdhan();
    return () => {
      cancelled = true;
      audioRef.current?.pause();
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [open, audioMuted, voice.url]);

  if (!open) return null;

  const handleToggleAudio = () => {
    const el = audioRef.current;
    if (audioMuted) {
      setAudioMuted(false);
      return;
    }
    if (el && !playing) {
      setAudioError('');
      el.play()
        .then(() => setPlaying(true))
        .catch(() => setAudioError('تعذر تشغيل الصوت تلقائيًا.'));
      return;
    }
    setAudioMuted(true);
    el?.pause();
    setPlaying(false);
  };

  const handleAction = (reason: 'finished' | 'prayed') => {
    audioRef.current?.pause();
    setPlaying(false);
    onDismiss(reason);
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={`حان الآن وقت صلاة ${prayerName}`}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-center p-5 sm:p-8 text-white select-none overflow-hidden"
    >
      <audio
        ref={audioRef}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
      />

      {/* Chosen Sacred or Nature Fullscreen Background Photo */}
      <img
        src={background.url}
        alt={background.name}
        className="absolute inset-0 w-full h-full object-cover"
      />
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(2,23,18,0.62) 0%, rgba(3,28,21,0.72) 52%, rgba(2,18,14,0.92) 100%)',
        }}
      />

      {/* Top subtle audio toggle & location */}
      <div className="absolute top-safe pt-4 left-5 right-5 flex items-center justify-between max-w-xl mx-auto z-10">
        <span className="text-xs font-semibold text-[#F5DE9E] drop-shadow">
          {isPreview ? 'معاينة شاشة الأذان' : `توقيت ${cityName}`} · {voice.name}
        </span>
        <button
          type="button"
          onClick={handleToggleAudio}
          className="min-h-[40px] px-3.5 rounded-full bg-black/45 backdrop-blur-sm hover:bg-black/60 border border-[#DFC389]/55 text-xs flex items-center gap-1.5 cursor-pointer"
        >
          {audioMuted ? (
            <>
              <VolumeX className="w-4 h-4 text-amber-200" />
              <span>تشغيل الأذان</span>
            </>
          ) : (
            <>
              <Volume2 className={`w-4 h-4 text-[#F5DE9E] ${playing ? 'animate-pulse' : ''}`} />
              <span>{playing ? 'إسكات الصوت' : 'تشغيل الأذان'}</span>
            </>
          )}
        </button>
      </div>

      {/* Sanctuary Card */}
      <div className="relative z-10 w-full max-w-md text-center space-y-5 mt-8">
        <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
          <span className="absolute inset-0 rounded-full border-2 border-[#F0D58B]/50 animate-ping" />
          <div className="w-18 h-18 rounded-full bg-gradient-to-b from-[#F5DE9E] to-[#C5A059] text-[#05231B] flex items-center justify-center shadow-[0_0_45px_rgba(240,213,139,0.5)]">
            <MoonStar className="w-9 h-9" />
          </div>
        </div>

        <div className="space-y-1.5 drop-shadow">
          <p className="text-sm sm:text-base font-medium text-[#F5DE9E]">
            حَانَ الآنَ مَوْعِدُ صَلَاةِ
          </p>
          <h1 className="text-4xl sm:text-5xl font-display font-bold text-white drop-shadow-lg">
            {prayerName}
          </h1>
          <p className="text-lg sm:text-xl tabular-nums text-[#F5DE9E] font-bold">
            {prayerTime}
          </p>
        </div>

        {/* Ornate Allahu Akbar Calligraphy */}
        <div className="rounded-3xl bg-black/45 backdrop-blur-md border border-[#DFC389]/50 px-6 py-4 space-y-2 shadow-xl">
          <p className="font-quran text-3xl sm:text-4xl text-[#F5DE9E] leading-[2.2]">
            اللهُ أَكْبَرُ، اللهُ أَكْبَرُ
          </p>
          <p className="font-display text-sm sm:text-base text-white/95 leading-relaxed">
            أَشْهَدُ أَنْ لَا إِلٰهَ إِلَّا اللهُ · أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللهِ
          </p>
          <p className="text-xs text-[#F0D58B]/90">
            حَيَّ عَلَى الصَّلَاةِ · حَيَّ عَلَى الْفَلَاحِ
          </p>
        </div>

        {audioError && (
          <p className="text-xs font-semibold text-[#F5DE9E] bg-black/45 rounded-xl px-3 py-2">
            {audioError}
          </p>
        )}

        {/* Mandatory Dismiss Buttons */}
        <div className="grid grid-cols-2 gap-3 pt-1">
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
            className="min-h-[54px] rounded-2xl bg-black/45 backdrop-blur-sm hover:bg-black/60 border-2 border-[#DFC389]/75 text-[#F5DE9E] font-display font-bold text-lg flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-transform"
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
