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
import { DEFAULT_LIVE_RADIOS, fetchLiveRadios } from '../services/quranService';
import { RadioStation } from '../types/app';
import { PageHeader } from './CommonUI';

export function RadioView({ onBack }: { onBack?: () => void }) {
  const [stations, setStations] = useState<RadioStation[]>(DEFAULT_LIVE_RADIOS);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<RadioStation | null>(null);
  const [status, setStatus] = useState<'idle' | 'connecting' | 'playing' | 'error'>('idle');
  const [volume, setVolume] = useState(0.85);
  const [elapsedSec, setElapsedSec] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    fetchLiveRadios().then(setStations).catch(() => {});
  }, []);

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = volume;
  }, [volume]);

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

  const playStation = (station: RadioStation) => {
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
    // Force HTTPS to avoid browser mixed-content blocking of live radio
    el.src = station.url.replace(/^http:\/\//i, 'https://');
    el.volume = volume;
    el.load();
    el.play()
      .then(() => setStatus('playing'))
      .catch(() => setStatus('error'));
  };

  const filtered = query.trim()
    ? stations.filter((st) => st.name.includes(query.trim()) || st.category.includes(query.trim()))
    : stations;

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="الإذاعة والبث المباشر"
        subtitle="بث إذاعي مباشر حقيقي عبر HTTPS فقط — جميع المحطات متصلة مباشرة دون ملفات مسجلة"
        onBack={onBack}
      />

      <audio
        ref={audioRef}
        preload="none"
        onPlaying={() => setStatus('playing')}
        onWaiting={() => setStatus('connecting')}
        onStalled={() => setStatus('connecting')}
        onError={() => setStatus('error')}
      />

      {/* Active Live Player */}
      {active && (
        <div className="rounded-2xl p-5 bg-[#064E3B] text-white border border-[#C5A059]/45 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
                <Radio className="w-6 h-6 text-[#DFC389]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs text-[#DFC389] flex items-center gap-2">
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
                className="w-12 h-12 rounded-full bg-[#C5A059] text-[#081511] flex items-center justify-center cursor-pointer"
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
            <Volume2 className="w-4 h-4 text-[#DFC389]" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              aria-label="مستوى الصوت"
              className="w-36 accent-[#C5A059]"
            />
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
          className="w-full rounded-xl border border-[#064E3B]/15 dark:border-white/15 bg-white dark:bg-[#0F231C] pr-10 pl-4 py-2.5 text-sm"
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
                  ? 'border-[#064E3B] bg-[#064E3B]/10 dark:border-[#C5A059] dark:bg-[#C5A059]/15'
                  : 'border-[#064E3B]/10 dark:border-white/10 bg-white dark:bg-[#0F231C] hover:border-[#064E3B]/40'
              }`}
            >
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold truncate">{st.name}</p>
                <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                  {st.category} · {st.country}
                </p>
              </div>
              <span className="w-10 h-10 rounded-full bg-[#064E3B]/10 dark:bg-[#C5A059]/20 text-[#064E3B] dark:text-[#DFC389] flex items-center justify-center shrink-0">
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
