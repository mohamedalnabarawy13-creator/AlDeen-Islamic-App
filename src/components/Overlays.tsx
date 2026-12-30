import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, Volume2, X } from 'lucide-react';
import {
  AdhanBackgroundId,
  AdhanVoiceId,
  getAdhanBackground,
  getAdhanVoice,
} from '../data/adhanConfig';
import { pickDhikrAudioForPhrase } from '../data/dhikrVoices';
import { getOfflineAudioObjectUrl } from '../services/storage';

/**
 * Full-screen Adhan overlay: crystal-clear, unblurred sacred/nature background photo,
 * pure prayer call text ONLY, and a single clean "صَلَّيْتُ" button.
 */
export function AdhanOverlay({
  open,
  prayerName,
  prayerTime,
  cityName,
  adhanVoiceId,
  adhanBackgroundId,
  vibrationEnabled = true,
  onDismiss,
}: {
  open: boolean;
  prayerName: string;
  prayerTime: string;
  cityName: string;
  adhanVoiceId?: AdhanVoiceId;
  adhanBackgroundId?: AdhanBackgroundId;
  vibrationEnabled?: boolean;
  isPreview?: boolean;
  onDismiss: (reason: 'finished' | 'prayed') => void;
}) {
  const [audioError, setAudioError] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const voice = getAdhanVoice(adhanVoiceId);
  const background = getAdhanBackground(adhanBackgroundId);

  useEffect(() => {
    if (!open) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setAudioError(false);
      return;
    }

    let cancelled = false;
    let objectUrlToRevoke: string | null = null;
    setAudioError(false);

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
      } catch {
        if (!cancelled) setAudioError(true);
      }
    };

    if (vibrationEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([220, 120, 220]);
      } catch {
        // ignore vibration errors
      }
    }
    void startRealAdhan();
    return () => {
      cancelled = true;
      audioRef.current?.pause();
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [open, voice.url, vibrationEnabled]);

  if (!open) return null;

  const handleTapOverlayToStartAudio = () => {
    if (!audioError) return;
    const el = audioRef.current;
    if (!el) return;
    el.play()
      .then(() => setAudioError(false))
      .catch(() => {});
  };

  const handlePrayed = () => {
    audioRef.current?.pause();
    onDismiss('prayed');
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={`حان الآن وقت صلاة ${prayerName}`}
      onClick={handleTapOverlayToStartAudio}
      className="fixed inset-0 z-[120] flex flex-col items-center justify-between py-14 px-6 text-white select-none overflow-hidden"
    >
      <audio ref={audioRef} />

      {/* Crystal-clear, completely SHARP, unblurred full-screen background image */}
      <img
        src={background.url}
        alt={background.name}
        className="absolute inset-0 w-full h-full object-cover object-center"
      />

      {/* Minimal feather-light gradient solely at bottom edge for text contrast — ZERO blur */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0) 35%, rgba(0,0,0,0) 60%, rgba(0,0,0,0.45) 100%)',
        }}
      />

      {/* Top Prayer Text ONLY — floating cleanly on the clear photo */}
      <div
        className="relative z-10 text-center space-y-2 pt-safe"
        style={{ textShadow: '0 2px 12px rgba(0,0,0,0.85), 0 1px 3px rgba(0,0,0,0.95)' }}
      >
        <p className="text-sm sm:text-base font-medium text-[#F3D992]">
          حان الآن موعد صلاة
        </p>
        <h1 className="text-5xl sm:text-6xl font-display font-bold text-white leading-tight">
          {prayerName}
        </h1>
        <p className="text-lg sm:text-xl font-bold tabular-nums text-[#F3D992]">
          {prayerTime} · {cityName}
        </p>
      </div>

      {/* Bottom: Pure Adhan Calligraphy + Single "صَلَّيْتُ" Button ONLY */}
      <div
        className="relative z-10 w-full max-w-sm text-center space-y-6 pb-safe"
        style={{ textShadow: '0 2px 14px rgba(0,0,0,0.9), 0 1px 4px rgba(0,0,0,0.95)' }}
      >
        <div className="space-y-1.5">
          <p className="font-quran text-3xl sm:text-4xl text-[#F3D992] leading-[1.9]">
            اللهُ أَكْبَرُ، اللهُ أَكْبَرُ
          </p>
          <p className="font-display text-sm sm:text-base text-white leading-relaxed">
            حَيَّ عَلَى الصَّلَاةِ · حَيَّ عَلَى الْفَلَاحِ
          </p>
          {audioError && (
            <p className="text-xs text-[#F3D992] pt-1">
              اضغط في أي مكان لتشغيل صوت الأذان
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handlePrayed();
          }}
          className="w-full max-w-[220px] mx-auto min-h-[54px] rounded-full bg-gradient-to-l from-[#F3D992] via-[#E6C677] to-[#C8A24D] text-[#061527] font-display font-bold text-xl flex items-center justify-center shadow-2xl cursor-pointer hover:brightness-105 active:scale-[0.97] transition-transform"
          style={{ textShadow: 'none' }}
        >
          صَلَّيْتُ
        </button>
      </div>
    </div>
  );
}

/**
 * Floating Salawat & Dhikr Reminder card using REAL reverent human MP3 recordings
 * bundled offline inside /audio/dhikr-*.mp3 (NO synthetic AI TTS).
 */
export function DhikrReminderBanner({
  open,
  phrase,
  repeats,
  dhikrVoiceId,
  soundEnabled = true,
  vibrationEnabled = true,
  onClose,
}: {
  open: boolean;
  phrase: string;
  repeats: number;
  dhikrVoiceId?: string;
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
  onClose: () => void;
}) {
  const [cycle, setCycle] = useState(0);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const runIdRef = useRef(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const voice = pickDhikrAudioForPhrase(phrase, dhikrVoiceId);

  useEffect(() => {
    const myRunId = ++runIdRef.current;

    if (!open || !phrase.trim()) {
      setCycle(0);
      setPlaying(false);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      return;
    }

    const totalCycles = Math.max(1, Math.min(10, Math.round(Number(repeats) || 1)));
    let cancelled = false;
    let currentCycle = 0;
    let gapTimer: number | null = null;
    let closeTimer: number | null = null;

    const isStale = () => cancelled || myRunId !== runIdRef.current;

    const safetyTimer = window.setTimeout(() => {
      if (!isStale()) {
        audioRef.current?.pause();
        onCloseRef.current();
      }
    }, Math.max(15000, totalCycles * (voice.durationSec * 1000 + 2500) + 6000));

    const el = audioRef.current;
    const finishAll = () => {
      if (isStale()) return;
      setPlaying(false);
      closeTimer = window.setTimeout(() => {
        if (!isStale()) onCloseRef.current();
      }, 1200);
    };

    const playNext = async () => {
      if (isStale() || !el) return;
      if (currentCycle >= totalCycles) {
        finishAll();
        return;
      }
      currentCycle += 1;
      setCycle(currentCycle);
      setPlaying(true);
      try {
        el.pause();
        el.src = voice.url;
        el.currentTime = 0;
        el.loop = false;
        el.volume = 1;
        await el.play();
      } catch {
        if (isStale()) return;
        setPlaying(false);
        gapTimer = window.setTimeout(() => finishAll(), 4500);
      }
    };

    const handleEnded = () => {
      if (isStale()) return;
      if (currentCycle >= totalCycles) {
        finishAll();
      } else {
        gapTimer = window.setTimeout(() => {
          void playNext();
        }, 700);
      }
    };

    if (vibrationEnabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate([80, 50, 80]);
      } catch {
        // ignore vibration errors
      }
    }

    el?.addEventListener('ended', handleEnded);
    if (soundEnabled) {
      void playNext();
    } else {
      setPlaying(false);
      closeTimer = window.setTimeout(() => {
        if (!isStale()) onCloseRef.current();
      }, 4200);
    }

    return () => {
      cancelled = true;
      window.clearTimeout(safetyTimer);
      if (gapTimer !== null) window.clearTimeout(gapTimer);
      if (closeTimer !== null) window.clearTimeout(closeTimer);
      el?.removeEventListener('ended', handleEnded);
      el?.pause();
    };
  }, [open, phrase, repeats, voice.url, voice.durationSec, soundEnabled, vibrationEnabled]);

  if (!open) return null;

  const safeRepeats = Math.max(1, Math.min(10, Math.round(Number(repeats) || 1)));

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[110] w-[calc(100%-1.5rem)] max-w-md navy-glass-card rounded-3xl p-4 sm:p-5 text-white shadow-2xl"
    >
      <audio ref={audioRef} preload="auto" />

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#F3D992]">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>تذكير بالذِّكر · {voice.reciter}</span>
        </div>
        <button
          type="button"
          onClick={() => {
            audioRef.current?.pause();
            onClose();
          }}
          aria-label="إغلاق التذكير"
          className="p-1 rounded-full hover:bg-white/15 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="font-display text-xl sm:text-2xl font-bold text-[#F3D992] text-center py-3 leading-relaxed">
        {phrase}
      </p>

      <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#E6C677]/30">
        <span className="text-[11px] text-white/85 flex items-center gap-1.5 tabular-nums">
          <Volume2 className={`w-3.5 h-3.5 text-[#F3D992] ${playing ? 'animate-pulse' : ''}`} />
          {playing
            ? safeRepeats === 1
              ? 'تشغيل الذكر مرة واحدة'
              : `التكرار ${cycle} من ${safeRepeats}`
            : safeRepeats === 1
            ? 'تم التذكير مرة واحدة — سيختفي تلقائيًا'
            : `تم التذكير (${safeRepeats} مرات) — سيختفي تلقائيًا`}
        </span>
        <span className="text-[11px] text-[#E6C677]/90">يعمل بدون نت</span>
      </div>
    </div>
  );
}
