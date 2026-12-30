// Natural Human-Like Arabic Speech Engine powered by Gemini 3.8 Flash Lite TTS (/api/audio/tts)
// with two-tier caching (in-memory Map + persistent Cache API) and silent prefetching for instant replay.
// Avoids robotic browser speechSynthesis voices and syncs word-by-word highlighting to real WAV duration.

import { apiUrl, safeParseJson } from './api';

export type SpeechStatus = 'idle' | 'preparing-engine' | 'preparing-text' | 'playing' | 'error';

export interface FastSpeechOptions {
  rate?: number;
  voice?: 'Charon' | 'Kore' | 'Puck' | 'Fenrir' | 'Zephyr';
  style?: string;
  onLoading?: (loading: boolean) => void;
  onStatus?: (status: SpeechStatus, label?: string) => void;
  onStart?: () => void;
  onWordIndex?: (wordIndex: number, totalWords: number) => void;
  onEnd?: () => void;
  onError?: () => void;
}

const TTS_CACHE_NAME = 'aldeen-tts-cache-v1';
const DEFAULT_VOICE = 'Charon';
const DEFAULT_STYLE =
  'Calm, warm, eloquent natural Arabic scholar voice speaking clearly with gentle human pauses.';

export const ADHAN_SPEECH_TEXT =
  'اللهُ أَكْبَرُ، اللهُ أَكْبَرُ. اللهُ أَكْبَرُ، اللهُ أَكْبَرُ. أَشْهَدُ أَنْ لَا إِلٰهَ إِلَّا اللهُ، أَشْهَدُ أَنْ لَا إِلٰهَ إِلَّا اللهُ. أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللهِ، أَشْهَدُ أَنَّ مُحَمَّدًا رَسُولُ اللهِ. حَيَّ عَلَى الصَّلَاةِ، حَيَّ عَلَى الصَّلَاةِ. حَيَّ عَلَى الْفَلَاحِ، حَيَّ عَلَى الْفَلَاحِ. اللهُ أَكْبَرُ، اللهُ أَكْبَرُ. لَا إِلٰهَ إِلَّا اللهُ.';

export const ADHAN_STYLE =
  'Solemn, reverent Arabic Adhan voice reciting slowly once only with calm pauses.';

export const SALAWAT_STYLE =
  'Calm, warm, reverent Arabic voice reciting slowly once only.';

const memoryBlobUrls = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string>>();
let ttsCooldownUntil = 0;

let activeAudio: HTMLAudioElement | null = null;
let activeTimer: number | null = null;
let activePauseTimeout: number | null = null;
let activeUtterance: SpeechSynthesisUtterance | null = null;
let activeSessionId = 0;

// Separate reusable player for ultra-fast Tasbeeh tap replay (<15ms from memory cache)
const dhikrAudioMap = new Map<string, HTMLAudioElement>();

// One-time user-gesture unlock for Android WebView & iOS Safari autoplay restrictions
let sharedAudioCtx: AudioContext | null = null;
let audioUnlocked = false;
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

export function unlockAudioPlayback(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) {
      if (!sharedAudioCtx) {
        sharedAudioCtx = new AudioCtx();
      }
      if (sharedAudioCtx.state === 'suspended') {
        void sharedAudioCtx.resume().catch(() => {});
      }
    }
    if (!audioUnlocked) {
      audioUnlocked = true;
      const el = new Audio(SILENT_WAV_DATA_URI);
      el.volume = 0.01;
      void el.play().catch(() => {
        audioUnlocked = false;
      });
    }
    if ('speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      window.speechSynthesis.resume?.();
    }
  } catch {
    // ignore browser audio unlock errors
  }
}

// Ensure mobile browsers populate speechSynthesis voices eagerly
if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', () => {
      try {
        window.speechSynthesis.getVoices();
      } catch {
        // ignore
      }
    });
  } catch {
    // ignore
  }
}

function getBestArabicVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  try {
    const voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;
    const isAr = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().startsWith('ar');
    return (
      voices.find((v) => v.lang.toLowerCase() === 'ar-eg' && !v.localService) ||
      voices.find((v) => v.lang.toLowerCase() === 'ar-eg') ||
      voices.find((v) => v.lang.toLowerCase() === 'ar-sa') ||
      voices.find((v) => isAr(v) && !v.localService) ||
      voices.find((v) => isAr(v)) ||
      null
    );
  } catch {
    return null;
  }
}

function getNativeTtsPlugin(): {
  speak?: (opts: { text: string; lang?: string; rate?: number; pitch?: number }) => Promise<void>;
  stop?: () => Promise<void>;
} | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: { Plugins?: { TextToSpeech?: { speak?: (opts: { text: string; lang?: string; rate?: number; pitch?: number }) => Promise<void>; stop?: () => Promise<void> } } };
  }).Capacitor;
  const plugin = cap?.Plugins?.TextToSpeech;
  return plugin && typeof plugin.speak === 'function' ? plugin : null;
}

async function waitForSpeechVoices(timeoutMs = 700): Promise<SpeechSynthesisVoice | null> {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const existing = getBestArabicVoice();
  if (existing) return existing;
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener?.('voiceschanged', finish);
      resolve(getBestArabicVoice());
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', finish);
    window.setTimeout(finish, timeoutMs);
    try {
      window.speechSynthesis.getVoices();
    } catch {
      finish();
    }
  });
}

function cancelSystemSpeech(): void {
  activeUtterance = null;
  const nativeTts = getNativeTtsPlugin();
  if (nativeTts?.stop) {
    nativeTts.stop().catch(() => {});
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  }
}

/**
 * Speak Arabic text immediately via native plugin (if installed) or Web Speech API
 * with real word-boundary + timer fallback highlighting so words always animate smoothly.
 */
function speakArabicImmediate(
  text: string,
  words: string[],
  rate: number,
  sessionId: number,
  callbacks: {
    onLoading?: (loading: boolean) => void;
    onStatus?: (status: SpeechStatus, label?: string) => void;
    onStart?: () => void;
    onWordIndex?: (wordIndex: number, totalWords: number) => void;
    onEnd?: () => void;
  },
  fallbackSilent: () => void
): void {
  const safeRate = Math.min(1.3, Math.max(0.78, rate * 0.96));
  const nativeTts = getNativeTtsPlugin();

  const startTimerWordSync = () => {
    let idx = 0;
    const stepMs = Math.max(190, Math.round(330 / safeRate));
    callbacks.onWordIndex?.(0, words.length);
    if (activeTimer !== null) window.clearInterval(activeTimer);
    activeTimer = window.setInterval(() => {
      if (sessionId !== activeSessionId) {
        if (activeTimer !== null) {
          window.clearInterval(activeTimer);
          activeTimer = null;
        }
        return;
      }
      if (idx < words.length - 1) {
        idx += 1;
        callbacks.onWordIndex?.(idx, words.length);
      }
    }, stepMs);
  };

  if (nativeTts?.speak) {
    callbacks.onLoading?.(false);
    callbacks.onStart?.();
    startTimerWordSync();
    const tryNative = (langs: string[], idx = 0) => {
      if (sessionId !== activeSessionId) return;
      nativeTts
        .speak!({ text, lang: langs[idx], rate: safeRate, pitch: 1.0 })
        .then(() => {
          if (sessionId !== activeSessionId) return;
          if (activeTimer !== null) {
            window.clearInterval(activeTimer);
            activeTimer = null;
          }
          callbacks.onWordIndex?.(Math.max(0, words.length - 1), words.length);
          callbacks.onEnd?.();
        })
        .catch(() => {
          if (sessionId !== activeSessionId) return;
          if (idx + 1 < langs.length) {
            tryNative(langs, idx + 1);
          } else {
            fallbackSilent();
          }
        });
    };
    tryNative(['ar-EG', 'ar-SA', 'ar']);
    return;
  }

  if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
    fallbackSilent();
    return;
  }

  const startBrowserSpeech = (voice: SpeechSynthesisVoice | null) => {
    if (sessionId !== activeSessionId) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      if (voice) {
        utterance.voice = voice;
        utterance.lang = voice.lang;
      } else {
        utterance.lang = 'ar-EG';
      }
      utterance.rate = safeRate;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;
      activeUtterance = utterance;

    let started = false;
    let boundarySeen = false;
    let finished = false;
    const finishOnce = () => {
      if (finished || sessionId !== activeSessionId) return;
      finished = true;
      if (activeTimer !== null) {
        window.clearInterval(activeTimer);
        activeTimer = null;
      }
      if (activePauseTimeout !== null) {
        window.clearTimeout(activePauseTimeout);
        activePauseTimeout = null;
      }
      activeUtterance = null;
      callbacks.onWordIndex?.(Math.max(0, words.length - 1), words.length);
      callbacks.onEnd?.();
    };

    const ensureStarted = () => {
      if (started || sessionId !== activeSessionId) return;
      started = true;
      callbacks.onLoading?.(false);
      callbacks.onStart?.();
      startTimerWordSync();
    };

    utterance.onstart = ensureStarted;

    utterance.onboundary = (event: SpeechSynthesisEvent) => {
      if (sessionId !== activeSessionId) return;
      ensureStarted();
      if (event.name === 'word' || typeof event.charIndex === 'number') {
        if (!boundarySeen) {
          boundarySeen = true;
          if (activeTimer !== null) {
            window.clearInterval(activeTimer);
            activeTimer = null;
          }
        }
        const before = text.slice(0, event.charIndex).trim();
        const wordIdx = before ? before.split(/\s+/).length : 0;
        callbacks.onWordIndex?.(Math.min(words.length - 1, Math.max(0, wordIdx)), words.length);
      }
    };

    utterance.onend = finishOnce;
    utterance.onerror = () => {
      if (sessionId !== activeSessionId) return;
      // Only fall back silently if it never even started speaking
      if (!started) {
        fallbackSilent();
      } else {
        finishOnce();
      }
    };

    // Android WebView sometimes omits onstart: trigger visual start shortly after speak()
    if (activePauseTimeout !== null) window.clearTimeout(activePauseTimeout);
    activePauseTimeout = window.setTimeout(ensureStarted, 180);

    // Safety finish guard in case onend is dropped by browser engine
    const maxEstMs = Math.max(6000, Math.round((words.length * 480) / safeRate) + 4000);
    window.setTimeout(() => {
      if (sessionId === activeSessionId && !finished && !window.speechSynthesis.speaking) {
        finishOnce();
      }
    }, maxEstMs);

      window.speechSynthesis.resume?.();
      window.speechSynthesis.speak(utterance);
    } catch {
      fallbackSilent();
    }
  };

  callbacks.onStatus?.('preparing-engine', 'جارٍ تجهيز الصوت العربي...');
  waitForSpeechVoices(700).then(startBrowserSpeech).catch(() => startBrowserSpeech(null));
}

export function splitArabicWords(text: string): string[] {
  return text
    .replace(/[*#_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
}

export function cleanForSpeech(text: string): string {
  const base = text
    .replace(/[*#_`>]/g, '')
    .replace(/[﴿﴾«»[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const isShortVoweledSacred = base.length <= 360 && /اللهُ|أَكْبَرُ|اللهم|سُبْحَانَ/.test(base);
  const smoothed = isShortVoweledSacred
    ? base
    : base.replace(/[\u064B-\u065F\u0670]/g, '');
  return smoothed.slice(0, 1480);
}

function buildCacheKey(text: string, voice = DEFAULT_VOICE, style = DEFAULT_STYLE): string {
  const normalized = cleanForSpeech(text);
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
    // 1. Check persistent Cache API first for instant replay (zero latency)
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

    // Skip network immediately during active rate-limit cooldown so audio plays instantly
    if (Date.now() < ttsCooldownUntil) {
      throw new Error('tts_cooldown_active');
    }

    // 2. Fetch flagship natural human WAV (gemini-3.8-flash-tts) with fast fail on 404/unreachable
    let res: Response | null = null;
    let lastFetchErr: unknown = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctrl = new AbortController();
      const timer = window.setTimeout(() => ctrl.abort(), attempt === 0 ? 7500 : 6000);
      try {
        res = await fetch(apiUrl('/api/audio/tts'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: cleaned, voice, style }),
          signal: ctrl.signal,
        });
        lastFetchErr = null;
        if (res.ok || res.status === 429 || res.status === 404) break;
        if (attempt === 0 && res.status >= 500) {
          await new Promise((r) => window.setTimeout(r, 350));
          continue;
        }
        break;
      } catch (fetchErr) {
        lastFetchErr = fetchErr;
        if (attempt === 0) {
          await new Promise((r) => window.setTimeout(r, 250));
          continue;
        }
      } finally {
        window.clearTimeout(timer);
      }
    }
    if (!res) {
      ttsCooldownUntil = Math.max(ttsCooldownUntil, Date.now() + 25_000);
      throw lastFetchErr || new Error('tts_network_error');
    }
    if (!res.ok) {
      if (res.status === 429 || res.status === 404 || res.status >= 500) {
        const headerSec = Number(res.headers.get('Retry-After') || 0);
        let bodySec = 0;
        try {
          const errJson = await safeParseJson<{ retryAfterSec?: number }>(res);
          bodySec = Number(errJson?.retryAfterSec || 0);
        } catch {
          // ignore body parse failure
        }
        const waitSec =
          res.status === 429
            ? Math.max(30, Math.min(3600, bodySec || headerSec || 120))
            : res.status === 404
            ? 60
            : 15;
        ttsCooldownUntil = Date.now() + waitSec * 1000;
      }
      throw new Error(`tts_http_${res.status}`);
    }
    const json = await safeParseJson<{ audioBase64?: string; mimeType?: string }>(res);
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

/**
 * Preload high-quality AI TTS audio URL before revealing text so audio & text arrive together.
 * Resolves to null on timeout/offline without throwing.
 */
export async function preloadSpeechUrl(
  rawText: string,
  opts: { voice?: FastSpeechOptions['voice']; style?: string; timeoutMs?: number } = {}
): Promise<string | null> {
  const cleaned = cleanForSpeech(rawText);
  if (!cleaned) return null;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return null;
  const timeoutMs = opts.timeoutMs ?? 6500;
  try {
    return await Promise.race([
      fetchTtsBlobUrl(cleaned, { voice: opts.voice, style: opts.style }),
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), timeoutMs)),
    ]);
  } catch {
    return null;
  }
}

/**
 * Play a preloaded high-quality WAV URL immediately (zero fetch delay).
 * Falls back gracefully to local Arabic speech if playback is rejected.
 */
export function playPreloadedAudio(
  preloadedUrl: string | null,
  rawText: string,
  options: FastSpeechOptions = {}
): () => void {
  if (!preloadedUrl) {
    return speakInstant(rawText, options);
  }
  stopSpeech();
  const sessionId = activeSessionId;
  const words = splitArabicWords(rawText);
  const cleaned = cleanForSpeech(rawText);
  const rate = Math.min(1.5, Math.max(0.75, options.rate ?? 1));

  try {
    const audio = new Audio(preloadedUrl);
    audio.playbackRate = rate;
    activeAudio = audio;
    options.onLoading?.(false);

    audio.onplay = () => {
      if (sessionId !== activeSessionId) return;
      options.onStatus?.('playing', 'جارٍ التشغيل...');
      options.onStart?.();
    };
    audio.onended = () => {
      if (sessionId !== activeSessionId) return;
      activeAudio = null;
      options.onStatus?.('idle');
      options.onEnd?.();
    };
    audio.onerror = () => {
      if (sessionId !== activeSessionId) return;
      activeAudio = null;
      options.onStatus?.('preparing-engine', 'جارٍ التبديل لصوت الجهاز...');
      speakArabicImmediate(cleaned, words, rate, sessionId, options, () => {
        options.onStatus?.('error', 'تعذر تشغيل الصوت — اضغط إعادة المحاولة');
        options.onError?.();
        options.onEnd?.();
      });
    };
    audio.play().catch(() => {
      if (sessionId !== activeSessionId) return;
      activeAudio = null;
      options.onStatus?.('preparing-engine', 'جارٍ التبديل لصوت الجهاز...');
      speakArabicImmediate(cleaned, words, rate, sessionId, options, () => {
        options.onStatus?.('error', 'تعذر تشغيل الصوت — اضغط إعادة المحاولة');
        options.onError?.();
        options.onEnd?.();
      });
    });
  } catch {
    options.onStatus?.('preparing-engine', 'جارٍ التبديل لصوت الجهاز...');
    speakArabicImmediate(cleaned, words, rate, sessionId, options, () => {
      options.onStatus?.('error', 'تعذر تشغيل الصوت — اضغط إعادة المحاولة');
      options.onError?.();
      options.onEnd?.();
    });
  }

  return () => {
    if (sessionId === activeSessionId) stopSpeech();
  };
}

/** Silently prefetch only when online and not rate-limited */
export function prefetchSpeech(
  rawText: string,
  opts: { voice?: FastSpeechOptions['voice']; style?: string } = {}
): void {
  if (typeof window === 'undefined' || !navigator.onLine || Date.now() < ttsCooldownUntil) return;
  const cleaned = cleanForSpeech(rawText);
  if (!cleaned) return;
  fetchTtsBlobUrl(cleaned, opts)
    .then((url) => {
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
  cancelSystemSpeech();
}

/**
 * Play natural cached Gemini TTS audio first, and fall back IMMEDIATELY (<150ms)
 * to local Arabic speech when offline, rate-limited (429), or slow (>3.5s)
 * so the user always hears spoken audio in every section without dead silence.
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

  // Build punctuation-weighted cumulative duration curve so word-by-word reveal matches natural human pauses
  const wordWeight = (w: string): number => {
    const cleanLen = w.replace(/[\u064B-\u065F\u0670﴿﴾«»[\]]/g, '').length;
    let weight = Math.max(2.2, cleanLen * 1.05);
    if (/[،؛]/.test(w)) weight += 2.8;
    if (/[.؟!]/.test(w)) weight += 5.2;
    if (/[:]/.test(w)) weight += 3.6;
    if (/[﴿﴾]/.test(w)) weight += 1.8;
    return weight;
  };
  const totalWeight = words.reduce((acc, w) => acc + wordWeight(w), 0);
  const wordThresholds: number[] = [];
  let running = 0;
  for (const w of words) {
    running += wordWeight(w);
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
  options.onStatus?.('preparing-text', 'جارٍ تجهيز الصوت الطبيعي...');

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
        options.onStatus?.('playing', 'جارٍ التشغيل...');
        options.onStart?.();
        options.onWordIndex?.(0, words.length);
        lastReportedIdx = 0;
        if (activeTimer !== null) window.clearInterval(activeTimer);
        activeTimer = window.setInterval(syncWordFromAudio, 40);
      };

      audio.onended = () => {
        if (sessionId !== activeSessionId) return;
        if (activeTimer !== null) {
          window.clearInterval(activeTimer);
          activeTimer = null;
        }
        activeAudio = null;
        options.onStatus?.('idle');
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
        options.onStatus?.('preparing-engine', 'جارٍ التبديل لصوت الجهاز...');
        speakArabicImmediate(cleaned, words, rate, sessionId, options, () => {
          options.onStatus?.('error', 'تعذر تشغيل الصوت — اضغط إعادة المحاولة');
          options.onError?.();
          startSilentFallbackReveal();
        });
      };

      audio.play().catch(() => {
        if (sessionId !== activeSessionId) return;
        options.onStatus?.('preparing-engine', 'جارٍ التبديل لصوت الجهاز...');
        speakArabicImmediate(cleaned, words, rate, sessionId, options, () => {
          options.onStatus?.('error', 'تعذر تشغيل الصوت — اضغط إعادة المحاولة');
          options.onError?.();
          startSilentFallbackReveal();
        });
      });
    })
    .catch(() => {
      if (sessionId !== activeSessionId) return;
      options.onStatus?.('preparing-engine', 'جارٍ التبديل لصوت الجهاز...');
      speakArabicImmediate(cleaned, words, rate, sessionId, options, () => {
        options.onStatus?.('error', 'تعذر تشغيل الصوت — اضغط إعادة المحاولة');
        options.onError?.();
        startSilentFallbackReveal();
      });
    });

  return () => {
    if (sessionId === activeSessionId) stopSpeech();
  };
}

/**
 * Play a phrase repeatedly (e.g., for Salawat & Repeat reminders).
 * Plays cached natural Gemini WAV first; if rate-limited/offline/slow, speaks out loud immediately
 * using local Arabic speech for ALL requested repeats instead of falling back to a silent chime.
 */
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
  const cleaned = cleanForSpeech(rawText);
  const words = splitArabicWords(rawText);
  let current = 0;

  if (!cleaned) {
    options.onDone?.();
    return () => {};
  }

  const speakNextLocal = () => {
    if (sessionId !== activeSessionId) return;
    current += 1;
    if (current > total) {
      options.onDone?.();
      return;
    }
    options.onCycle?.(current, total);
    speakArabicImmediate(
      cleaned,
      words,
      0.95,
      sessionId,
      {
        onEnd: () => {
          if (sessionId !== activeSessionId) return;
          if (current < total) {
            activePauseTimeout = window.setTimeout(speakNextLocal, gapMs);
          } else {
            options.onDone?.();
          }
        },
      },
      () => {
        // Last-resort chime + timed pause if device has zero TTS engine
        playTasbeehChime(true);
        if (current < total) {
          activePauseTimeout = window.setTimeout(speakNextLocal, Math.max(1200, gapMs));
        } else {
          options.onDone?.();
        }
      }
    );
  };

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
        current -= 1;
        speakNextLocal();
      };
      await audio.play();
    } catch {
      if (sessionId !== activeSessionId) return;
      current -= 1;
      speakNextLocal();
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
 * Instant voice echo for Tasbeeh taps!
 * Plays pre-cached warm Gemini WAV from memory (<15ms latency),
 * or falls back immediately to local Arabic speech when rate-limited/offline.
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

  const speakShortLocal = () => {
    const nativeTts = getNativeTtsPlugin();
    if (nativeTts?.speak) {
      nativeTts.speak({ text: cleaned, lang: 'ar-EG', rate: 1.05, pitch: 1.0 }).catch(() => {});
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(cleaned);
      const voice = getBestArabicVoice();
      if (voice) {
        u.voice = voice;
        u.lang = voice.lang;
      } else {
        u.lang = 'ar-EG';
      }
      u.rate = 1.05;
      u.volume = 1.0;
      window.speechSynthesis.resume?.();
      window.speechSynthesis.speak(u);
    } catch {
      // ignore
    }
  };

  fetchTtsBlobUrl(cleaned, { voice: DEFAULT_VOICE, style: SALAWAT_STYLE })
    .then((url) => {
      const el = new Audio(url);
      el.preload = 'auto';
      dhikrAudioMap.set(key, el);
      el.play().catch(speakShortLocal);
    })
    .catch(speakShortLocal);
}
