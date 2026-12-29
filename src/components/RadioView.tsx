import React, { useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Pause,
  Play,
  Radio,
  RefreshCw,
  Search,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { apiUrl } from '../services/api';
import { DEFAULT_LIVE_RADIOS, fetchLiveRadios } from '../services/quranService';
import { RadioStation } from '../types/app';
import { PageHeader } from './CommonUI';

export function RadioView({ onBack }: { onBack?: () => void }) {
  const [stations, setStations] = useState<RadioStation[]>(DEFAULT_LIVE_RADIOS);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<RadioStation | null>(null);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'playing' | 'error'>('idle');
  const [volume, setVolume] = useState(1.6); // 160% boosted default for clear loud radio
  const [elapsedSec, setElapsedSec] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const sourceRef = useRef<MediaElementAudioSourceNode | null>(null);
  const fallbackQueueRef = useRef<string[]>([]);
  const fallbackIdxRef = useRef<number>(0);

  useEffect(() => {
    fetchLiveRadios().then(setStations).catch(() => {});
  }, []);

  const applyVolume = (val: number) => {
    const el = audioRef.current;
    if (gainRef.current) {
      gainRef.current.gain.value = val;
      if (el) el.volume = 1;
    } else if (el) {
      el.volume = Math.min(1, Math.max(0, val));
    }
  };

  useEffect(() => {
    applyVolume(volume);
  }, [volume]);

  const ensureBoostNode = (el: HTMLAudioElement) => {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      if (!sourceRef.current) {
        sourceRef.current = ctx.createMediaElementSource(el);
        const gain = ctx.createGain();
        gain.gain.value = volume;
        sourceRef.current.connect(gain);
        gain.connect(ctx.destination);
        gainRef.current = gain;
      } else if (gainRef.current) {
        gainRef.current.gain.value = volume;
      }
    } catch {
      // Fallback to max native volume if CORS or AudioContext blocks node creation
      el.volume = 1;
    }
  };

  useEffect(() => {
    if (status !== 'playing') {
      setElapsedSec(0);
      return;
    }
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [status]);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
    };
  }, []);

  const formatElapsed = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const playStation = async (station: RadioStation) => {
    const el = audioRef.current;
    if (!el) return;

    if (active?.id === station.id && status === 'playing') {
      el.pause();
      setStatus('idle');
      return;
    }

    if (!navigator.onLine) {
      setActive(station);
      setStatus('error');
      return;
    }

    setActive(station);
    setStatus('connecting');
    const safeUrl = station.url.replace(/^http:\/\//i, 'https://');
    const isRadiojar = safeUrl.includes('radiojar.com');
    const proxyUrl =
      station.id === 'cairo-quran-official' || safeUrl.includes('8s5u5tpdtwzuv')
        ? apiUrl('/api/radio-stream/cairo')
        : station.id === 'saudi-quran-official' || safeUrl.includes('0tpy1h0kxtzuv')
        ? apiUrl('/api/radio-stream/saudi')
        : null;

    const isNativeApp = Boolean(
      (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
    );

    // On standalone Android APK (with scoped radiojar.com network security config),
    // try the direct stream first so playback starts instantly even without a backend server.
    // On web browsers, prefer our HTTPS relay proxy first so mixed-content redirects stay HTTPS.
    const candidates = proxyUrl
      ? isNativeApp
        ? [safeUrl, proxyUrl]
        : [proxyUrl, safeUrl]
      : [safeUrl];

    fallbackQueueRef.current = candidates;
    fallbackIdxRef.current = 0;

    const isKnownCorsStream = (u: string) =>
      u.includes('qurango.net') || u.includes('/api/radio-stream/');

    const tryPlay = (idx: number) => {
      if (idx >= candidates.length) {
        setStatus('error');
        return;
      }
      fallbackIdxRef.current = idx;
      const target = candidates[idx];
      if (!isRadiojar && isKnownCorsStream(target) && !sourceRef.current) {
        try {
          el.crossOrigin = 'anonymous';
          ensureBoostNode(el);
        } catch {
          el.removeAttribute('crossorigin');
        }
      } else if (!sourceRef.current) {
        el.removeAttribute('crossorigin');
      }

      el.src = target;
      applyVolume(volume);
      el.load();

      el.play()
        .then(() => {
          if (audioCtxRef.current?.state === 'suspended') {
            audioCtxRef.current.resume().catch(() => {});
          }
          setStatus('playing');
        })
        .catch(() => {
          if (el.hasAttribute('crossorigin') && idx === candidates.length - 1) {
            el.removeAttribute('crossorigin');
            el.src = target;
            el.volume = 1;
            el.load();
            el.play()
              .then(() => setStatus('playing'))
              .catch(() => setStatus('error'));
          } else {
            tryPlay(idx + 1);
          }
        });
    };

    tryPlay(0);
  };

  const handleAudioError = () => {
    const nextIdx = fallbackIdxRef.current + 1;
    const queue = fallbackQueueRef.current;
    const el = audioRef.current;
    if (el && nextIdx < queue.length) {
      fallbackIdxRef.current = nextIdx;
      const target = queue[nextIdx];
      if (!sourceRef.current && !target.includes('qurango.net') && !target.includes('/api/radio-stream/')) {
        el.removeAttribute('crossorigin');
      }
      el.src = target;
      applyVolume(volume);
      el.load();
      el.play()
        .then(() => setStatus('playing'))
        .catch(() => setStatus('error'));
      return;
    }
    setStatus('error');
  };

  const filtered = query.trim()
    ? stations.filter((st) => st.name.includes(query.trim()) || st.category.includes(query.trim()))
    : stations;

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="الإذاعة والبث المباشر"
        subtitle="بث إذاعي مباشر حقيقي — إذاعة القاهرة والسعودية وكبار القراء"
        onBack={onBack}
      />

      <audio
        ref={audioRef}
        preload="none"
        onPlaying={() => setStatus('playing')}
        onWaiting={() => setStatus('connecting')}
        onStalled={() => setStatus('connecting')}
        onError={handleAudioError}
      />

      {/* Active Live Player */}
      {active && (
        <div className="rounded-2xl p-5 bg-[#0B2442] text-white border border-[#E6C677]/45 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                <Radio className="w-6 h-6 text-[#E6C677]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-[#E6C677] flex items-center gap-2">
                  {status === 'playing' && (
                    <>
                      <span className="inline-block w-2 h-2 rounded-full bg-red-400 animate-pulse" aria-hidden="true" />
                      <span>بث مباشر الآن</span>
                      <span className="tabular-nums text-white/80" dir="ltr">
                        {formatElapsed(elapsedSec)}
                      </span>
                    </>
                  )}
                  {status === 'connecting' && 'جارٍ الاتصال بالبث المباشر...'}
                  {status === 'error' && 'تعذر الاتصال بالمحطة حاليًا — جرّب إعادة الاتصال أو محطة أخرى'}
                  {status === 'idle' && 'متوقف مؤقتًا'}
                </p>
                <h2 className="text-lg font-display font-bold truncate">{active.name}</h2>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {status === 'error' && (
                <button
                  type="button"
                  onClick={() => playStation(active)}
                  className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>إعادة الاتصال</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => playStation(active)}
                aria-label={status === 'playing' ? 'إيقاف' : 'تشغيل'}
                className="w-12 h-12 rounded-full bg-[#E6C677] text-[#040F1E] flex items-center justify-center cursor-pointer"
              >
                {status === 'connecting' ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : status === 'playing' ? (
                  <Pause className="w-5 h-5 fill-current" />
                ) : (
                  <Play className="w-5 h-5 fill-current -mr-0.5" />
                )}
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-2 border-t border-white/15">
            <Volume2 className="w-4 h-4 text-[#E6C677]" />
            <input
              type="range"
              min={0}
              max={2}
              step={0.1}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="مستوى الصوت"
              className="w-40 accent-[#E6C677]"
            />
            <span className="text-xs tabular-nums text-[#F3D992]">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </div>
      )}

      {!navigator.onLine && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/40 text-xs flex items-center gap-2 text-amber-800 dark:text-amber-300">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>الإذاعة المباشرة تحتاج إلى اتصال بالإنترنت.</span>
        </div>
      )}

      <div className="relative">
        <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 opacity-50" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث باسم الإذاعة أو القارئ..."
          className="w-full rounded-xl border border-[#0B2442]/15 dark:border-white/15 bg-white dark:bg-[#071A31] pr-10 pl-4 py-2.5 text-sm"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {filtered.map((st) => {
          const isCurrent = active?.id === st.id;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => playStation(st)}
              className={`p-4 rounded-2xl border text-right flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                isCurrent
                  ? 'border-[#0B2442] bg-[#0B2442]/10 dark:border-[#E6C677] dark:bg-[#E6C677]/15'
                  : 'border-[#0B2442]/10 dark:border-white/10 bg-white dark:bg-[#071A31] hover:border-[#0B2442]/40'
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold truncate">{st.name}</p>
                <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                  {st.category} · {st.country}
                </p>
              </div>
              <span className="w-10 h-10 rounded-full bg-[#0B2442]/10 dark:bg-[#E6C677]/20 text-[#0B2442] dark:text-[#E6C677] flex items-center justify-center shrink-0">
                {isCurrent && status === 'playing' ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current" />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
