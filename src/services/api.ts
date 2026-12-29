// Smart API URL resolver so both Web App (same-origin) and standalone Android APK
// (Capacitor WebView running at https://localhost without a bundled Node server)
// reach the live backend seamlessly for Ask the Sheikh, Natural Voice TTS, Stories,
// Tajweed Tutor, Spiritual Search, Surah Info, and Memorization Judging.

const DEFAULT_REMOTE_API_BASE =
  'https://ais-pre-6eim2p4vcpm3qlo6l7hzff-954002634490.europe-west2.run.app';

export function isNativeCapacitorApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (
    window as unknown as {
      Capacitor?: { isNativePlatform?: () => boolean };
    }
  ).Capacitor;
  if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) {
    return true;
  }
  const proto = window.location.protocol;
  const host = window.location.hostname;
  if (proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:') {
    return true;
  }
  // Standalone Capacitor Android serves dist/ at https://localhost with no port
  if (host === 'localhost' && window.location.port === '') {
    return true;
  }
  return false;
}

export function getApiBaseUrl(): string {
  const envBase = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (envBase) return envBase.replace(/\/+$/, '');
  if (isNativeCapacitorApp()) return DEFAULT_REMOTE_API_BASE;
  return '';
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  return base ? `${base}${normalized}` : normalized;
}

/**
 * Safely parse a JSON response from the backend.
 * Prevents raw "Unexpected token '<', <!doctype..." errors if a proxy or WebView returns HTML.
 */
export async function safeParseJson<T = Record<string, any>>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('تعذر الاتصال بخادم الخدمة حاليًا. تأكد من اتصالك بالإنترنت ثم أعد المحاولة.');
  }
  return (await res.json()) as T;
}

/**
 * Convert raw fetch/WebView network errors (such as "Failed to fetch" inside an APK)
 * into a clear, helpful Arabic message for the user.
 */
export function formatApiErrorMessage(
  err: unknown,
  fallback = 'تعذر الاتصال بخادم الذكاء الاصطناعي حاليًا، يرجى المحاولة بعد قليل.'
): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('load failed') ||
    lower.includes('fetch failed') ||
    lower.includes('network request failed') ||
    lower.includes('aborterror')
  ) {
    if (isNativeCapacitorApp()) {
      return 'تعذر الوصول إلى خادم الذكاء الاصطناعي من التطبيق حاليًا. تأكد من اتصالك بالإنترنت، أو تأكد من نشر التطبيق (Publish) ليصبح الخادم متصلًا دائمًا.';
    }
    return 'تعذر الاتصال بالخادم حاليًا. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.';
  }
  return raw.trim() || fallback;
}

