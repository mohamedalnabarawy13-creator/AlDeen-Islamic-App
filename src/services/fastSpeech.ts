// Natural Human-Like Arabic Speech Engine powered by Gemini 3.8 Flash Lite TTS (/api/audio/tts)
// with two-tier caching (in-memory Map + persistent Cache API) and silent prefetching for instant replay.
// Avoids robotic browser speechSynthesis voices and syncs word-by-word highlighting to real WAV duration.

export interface FastSpeechOptions {
  rate?: number;
  voice?: 'Charon' | 'Kore' | 'Puck' | 'Fenrir' | 'Zephyr';
  style?: string;
  onLoading?: (loading: boolean) => void;
  onStart?: () => void;
  onWordIndex?: (wordIndex: number, totalWords: number) => void;
  onEnd?: () => void;
  onError?: () => void;
}

const TTS_CACHE_NAME = 'aldeen-tts-cache-v1';
const DEFAULT_VOICE = 'Charon';
const DEFAULT_STYLE =
  'Warm, calm, deeply respectful, natural human Arabic scholar voice with clear classical pronunciation for Quran and Hadith, smooth gentle cadence, never robotic.';

export const ADHAN_SPEECH_TEXT =
  'اللهُ أَكْبَرُ، اللهُ أَكْبَرُ. اللهُ أَكْبَرُ، اللهُ أَكْبَرُ. أَشْهَدُ أَنْ لَا إِلٰهَ إِلَّا اللهُ، أَشْهَدُ أَنْ لَا إِلٰهَ إِلَّا اللهُ. أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللهِ، أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللهِ. حَيَّ عَلَى الصَّلَاةِ، حَيَّ عَلَى الصَّلَاةِ. حَيَّ عَلَى الْفَلَاحِ، حَيَّ عَلَى الْفَلَاحِ. اللهُ أَكْبَرُ، اللهُ أَكْبَرُ. لَا إِلٰهَ إِلَّا اللهُ.';

export const ADHAN_STYLE =
  'Solemn, reverent, dignified, deeply resonant natural Arabic Adhan voice reciting Allahu Akbar slowly and majestically with clear pauses.';

export const SALAWAT_STYLE =
  'Gentle, warm, heartfelt, serene natural Arabic voice filled with peace and reverence, slow melodic cadence.';

const memoryBlobUrls = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string>>();

let activeAudio: HTMLAudioElement | null = null;
let activeTimer: number | null = null;
let activePauseTimeout: number | null = null;
let activeSessionId = 0;

// Separate reusable player for ultra-fast Tasbeeh tap replay (<15ms from memory cache)
const dhikrAudioMap = new Map<string, HTMLAudioElement>();

export function splitArabicWords(text: string): string[] {
  return text
    .replace(/[*#_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

export function cleanForSpeech(text: string): string {
  return text
    .replace(/[*#_`>]/g, '')
    .replace(/[﴿﴾«»[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1480);
}

function buildCacheKey(text: string, voice = DEFAULT_VOICE, style = DEFAULT_STYLE): string {
  const normalized = cleanForSpeech(text);
  // Deterministic lightweight hash for Cache API URL key
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  const raw = `${voice}|${style.slice(0, 40)}|${normalized}`;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b);
  }
  const hex = `${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}_${normalized.length}`;
  return `https://aldeen.local/tts/${hex}`;
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType || 'audio/wav' });
}

export async function fetchTtsBlobUrl(
  rawText: string,
  opts: { voice?: FastSpeechOptions['voice']; style?: string } = {}
): Promise<string> {
  const cleaned = cleanForSpeech(rawText);
  if (!cleaned) throw new Error('empty_text');

  const voice = opts.voice || DEFAULT_VOICE;
  const style = opts.style || DEFAULT_STYLE;
  const key = buildCacheKey(cleaned, voice, style);

  const mem = memoryBlobUrls.get(key);
  if (mem) return mem;

  const pending = inFlightRequests.get(key);
  if (pending) return pending;

  const promise = (async () => {
    // 1. Check persistent Cache API first for instant reload playback
    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(TTS_CACHE_NAME);
        const match = await cache.match(key);
        if (match) {
          const blob = await match.blob();
          const url = URL.createObjectURL(blob);
          memoryBlobUrls.set(key, url);
          return url;
        }
      } catch {
        // ignore cache read errors
      }
    }

    // 2. Fetch natural human-like WAV from Gemini 3.8 Flash Lite TTS endpoint
    const res = await fetch('/api/audio/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleaned, voice, style }),
    });
    if (!res.ok) {
      throw new Error(`tts_http_${res.status}`);
    }
    const json = (await res.json()) as { audioBase64?: string; mimeType?: string };
    if (!json.audioBase64) {
      throw new Error('tts_missing_audio');
    }

    const blob = base64ToBlob(json.audioBase64, json.mimeType || 'audio/wav');
    const url = URL.createObjectURL(blob);
    memoryBlobUrls.set(key, url);

    if (typeof caches !== 'undefined') {
      try {
        const cache = await caches.open(TTS_CACHE_NAME);
        await cache.put(
          key,
          new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/wav' } })
        );
      } catch {
        // ignore quota issues
      }
    }

    return url;
  })();

  inFlightRequests.set(key, promise);
  try {
    return await promise;
  } finally {
    inFlightRequests.delete(key);
  }
}

/** Silently prefetch and cache a phrase's natural Gemini voice WAV so future playback starts instantly */
export function prefetchSpeech(
  rawText: string,
  opts: { voice?: FastSpeechOptions['voice']; style?: string } = {}
): void {
  if (typeof window === 'undefined' || !navigator.onLine) return;
  const cleaned = cleanForSpeech(rawText);
  if (!cleaned) return;
  fetchTtsBlobUrl(cleaned, opts)
    .then((url) => {
      // Pre-warm an HTMLAudioElement for short phrases (e.g. Tasbeeh / Salawat)
      if (cleaned.length <= 80) {
        const key = buildCacheKey(cleaned, opts.voice || DEFAULT_VOICE, opts.style || DEFAULT_STYLE);
        if (!dhikrAudioMap.has(key)) {
          const el = new Audio(url);
          el.preload = 'auto';
          dhikrAudioMap.set(key, el);
        }
      }
    })
    .catch(() => {
      // silent prefetch failure
    });
}

export function stopSpeech(): void {
  activeSessionId += 1;
  if (activeTimer !== null) {
    window.clearInterval(activeTimer);
    activeTimer = null;
  }
  if (activePauseTimeout !== null) {
    window.clearTimeout(activePauseTimeout);
    activePauseTimeout = null;
  }
  if (activeAudio) {
    try {
      activeAudio.pause();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
}

/**
 * Play natural human-like Gemini TTS audio with smooth real-duration word-by-word highlight.
 * Falls back to quiet timed word reveal (never robotic speechSynthesis) only when completely offline or on error.
 */
export function speakInstant(rawText: string, options: FastSpeechOptions = {}): () => void {
  stopSpeech();
  const sessionId = activeSessionId;
  const words = splitArabicWords(rawText);
  const cleaned = cleanForSpeech(rawText);

  if (!cleaned || words.length === 0) {
    options.onEnd?.();
    return () => {};
  }

  const rate = Math.min(1.5, Math.max(0.75, options.rate ?? 1));

  // Build cumulative character weight so longer words receive proportionally longer highlight time
  const totalWeight = words.reduce((acc, w) => acc + Math.max(2, w.length), 0);
  const wordThresholds: number[] = [];
  let running = 0;
  for (const w of words) {
    running += Math.max(2, w.length);
    wordThresholds.push(running / totalWeight);
  }

  const startSilentFallbackReveal = () => {
    options.onLoading?.(false);
    options.onStart?.();
    let idx = 0;
    const stepMs = Math.max(170, Math.round(310 / rate));
    options.onWordIndex?.(0, words.length);
    activeTimer = window.setInterval(() => {
      if (sessionId !== activeSessionId) {
        if (activeTimer !== null) window.clearInterval(activeTimer);
        return;
      }
      idx += 1;
      if (idx < words.length) {
        options.onWordIndex?.(idx, words.length);
      } else {
        if (activeTimer !== null) {
          window.clearInterval(activeTimer);
          activeTimer = null;
        }
        options.onEnd?.();
      }
    }, stepMs);
  };

  options.onLoading?.(true);

  fetchTtsBlobUrl(cleaned, { voice: options.voice, style: options.style })
    .then((url) => {
      if (sessionId !== activeSessionId) return;
      const audio = new Audio(url);
      audio.playbackRate = rate;
      activeAudio = audio;

      let lastReportedIdx = -1;

      const syncWordFromAudio = () => {
        if (sessionId !== activeSessionId || !activeAudio) return;
        const dur = audio.duration;
        if (!dur || !Number.isFinite(dur) || dur <= 0) return;
        const progress = Math.min(0.999, Math.max(0, audio.currentTime / dur));
        let idx = 0;
        for (let i = 0; i < wordThresholds.length; i++) {
          if (progress <= wordThresholds[i]) {
            idx = i;
            break;
          }
          idx = i;
        }
        if (idx !== lastReportedIdx) {
          lastReportedIdx = idx;
          options.onWordIndex?.(idx, words.length);
        }
      };

      audio.onplay = () => {
        if (sessionId !== activeSessionId) return;
        options.onLoading?.(false);
        options.onStart?.();
        options.onWordIndex?.(0, words.length);
        lastReportedIdx = 0;
        if (activeTimer !== null) window.clearInterval(activeTimer);
        activeTimer = window.setInterval(syncWordFromAudio, 75);
      };

      audio.onended = () => {
        if (sessionId !== activeSessionId) return;
        if (activeTimer !== null) {
          window.clearInterval(activeTimer);
          activeTimer = null;
        }
        activeAudio = null;
        options.onWordIndex?.(words.length - 1, words.length);
        options.onEnd?.();
      };

      audio.onerror = () => {
        if (sessionId !== activeSessionId) return;
        if (activeTimer !== null) {
          window.clearInterval(activeTimer);
          activeTimer = null;
        }
        activeAudio = null;
        options.onLoading?.(false);
        options.onError?.();
      };

      audio.play().catch(() => {
        if (sessionId !== activeSessionId) return;
        // Browser autoplay blocked or audio decode issue: gracefully run word reveal
        startSilentFallbackReveal();
      });
    })
    .catch(() => {
      if (sessionId !== activeSessionId) return;
      startSilentFallbackReveal();
    });

  return () => {
    if (sessionId === activeSessionId) stopSpeech();
  };
}

/** Play a cached natural voice phrase repeatedly (e.g., for Salawat reminder or Adhan loop) */
export function speakRepeatedNatural(
  rawText: string,
  repeats: number,
  options: {
    voice?: FastSpeechOptions['voice'];
    style?: string;
    gapMs?: number;
    onCycle?: (current: number, total: number) => void;
    onDone?: () => void;
  } = {}
): () => void {
  stopSpeech();
  const sessionId = activeSessionId;
  const total = Math.max(1, Math.min(20, Math.round(repeats)));
  const gapMs = options.gapMs ?? 650;
  let current = 0;

  const playNext = async () => {
    if (sessionId !== activeSessionId) return;
    current += 1;
    if (current > total) {
      options.onDone?.();
      return;
    }
    options.onCycle?.(current, total);

    try {
      const url = await fetchTtsBlobUrl(rawText, {
        voice: options.voice,
        style: options.style,
      });
      if (sessionId !== activeSessionId) return;
      const audio = new Audio(url);
      activeAudio = audio;
      audio.onended = () => {
        if (sessionId !== activeSessionId) return;
        activeAudio = null;
        if (current < total) {
          activePauseTimeout = window.setTimeout(playNext, gapMs);
        } else {
          options.onDone?.();
        }
      };
      audio.onerror = () => {
        if (sessionId !== activeSessionId) return;
        activeAudio = null;
        options.onDone?.();
      };
      await audio.play();
    } catch {
      if (sessionId !== activeSessionId) return;
      playTasbeehChime(true);
      options.onDone?.();
    }
  };

  playNext();

  return () => {
    if (sessionId === activeSessionId) stopSpeech();
  };
}

let audioCtx: AudioContext | null = null;

/** Subtle instant click chime for tactile Tasbeeh taps (<5ms latency) */
export function playTasbeehChime(complete = false): void {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});

    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(complete ? 660 : 520, audioCtx.currentTime);
    if (complete) {
      osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.14);
    }
    gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + (complete ? 0.25 : 0.08));
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + (complete ? 0.26 : 0.09));
  } catch {
    // ignore if browser blocks audio context
  }
}

/** Gentle resonant Adhan chime fallback if device blocks autoplay or is offline */
export function playAdhanBellFallback(): void {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const notes = [392, 493.88, 587.33];
    notes.forEach((freq, idx) => {
      if (!audioCtx) return;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'triangle';
      const start = audioCtx.currentTime + idx * 0.28;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.06, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(start);
      osc.stop(start + 0.95);
    });
  } catch {
    // ignore
  }
}

/**
 * Instant natural voice echo for Tasbeeh taps!
 * Plays pre-cached warm Gemini WAV from memory (<15ms latency).
 */
export function speakDhikrInstant(
  phrase: string,
  voiceEnabled: boolean,
  completedTarget = false
): void {
  if (navigator.vibrate) {
    navigator.vibrate(completedTarget ? [35, 30, 50] : 14);
  }
  playTasbeehChime(completedTarget);
  if (!voiceEnabled) return;

  const cleaned = cleanForSpeech(phrase);
  if (!cleaned) return;
  const key = buildCacheKey(cleaned, DEFAULT_VOICE, SALAWAT_STYLE);
  const existing = dhikrAudioMap.get(key);
  if (existing) {
    try {
      existing.currentTime = 0;
      existing.play().catch(() => {});
      return;
    } catch {
      // fall through to fetch
    }
  }

  // First tap: fetch & cache warm natural voice so all subsequent taps are instant
  fetchTtsBlobUrl(cleaned, { voice: DEFAULT_VOICE, style: SALAWAT_STYLE })
    .then((url) => {
      const el = new Audio(url);
      el.preload = 'auto';
      dhikrAudioMap.set(key, el);
      el.play().catch(() => {});
    })
    .catch(() => {
      // chime already played; never fall back to robotic speechSynthesis
    });
}
