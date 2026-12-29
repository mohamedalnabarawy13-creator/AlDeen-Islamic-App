import React, { useState } from 'react';
import {
  ArrowRight,
  Download,
  Loader2,
  Square,
  Volume2,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PageHeader({
  title,
  subtitle,
  onBack,
  onExit,
  rightSlot,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  onExit?: () => void;
  rightSlot?: React.ReactNode;
}) {
  const exitHandler = onExit || onBack;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 mb-5 pb-3 border-b border-[#0B2442]/12 dark:border-[#E6C677]/20">
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {onBack && onExit && onExit !== onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="رجوع"
            className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center border border-[#0B2442]/15 dark:border-[#E6C677]/30 text-[#071A31] dark:text-[#F3D992] hover:bg-[#0B2442]/5 dark:hover:bg-white/5 transition-colors cursor-pointer shrink-0"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-display font-bold text-[#071A31] dark:text-[#F3D992] truncate">
            {title}
          </h1>
          {subtitle && (
            <p className="text-xs sm:text-sm text-[#516278] dark:text-[#9BB0CA] mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {rightSlot}
        {exitHandler && (
          <button
            type="button"
            onClick={exitHandler}
            aria-label="إغلاق والخروج"
            title="خروج"
            className="min-h-[42px] min-w-[42px] rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-white flex items-center justify-center shadow-sm transition-all cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`flex items-center gap-2 rounded-xl bg-gradient-to-l from-[#F3D992] to-[#C8A24D] text-[#061527] hover:brightness-105 transition-all cursor-pointer whitespace-nowrap shrink-0 font-bold ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'
        }`}
      >
        <Download className="w-4 h-4" />
        <span>تثبيت التطبيق</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="flex items-center gap-2 rounded-xl border border-[#E6C677]/45 px-3 py-2 text-xs font-medium text-[#071A31] dark:text-[#F3D992] hover:bg-[#E6C677]/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          <span>إضافة للشاشة</span>
        </button>
        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#071A31] p-6 border border-[#E6C677]/40">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-display font-bold text-[#071A31] dark:text-[#F3D992]">
                  تثبيت على iPhone / iPad
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <ol className="space-y-2 text-sm text-[#3C4F67] dark:text-[#C5D5E9] leading-7 list-decimal list-inside">
                <li>اضغط على زر <strong>مشاركة (Share)</strong> أسفل متصفح Safari.</li>
                <li>اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.</li>
                <li>اضغط <strong>إضافة</strong> ليظهر تطبيق «الدين الإسلامي» كأيقونة مستقلة.</li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full py-2.5 rounded-xl bg-gradient-to-l from-[#F3D992] to-[#C8A24D] text-[#061527] text-sm font-bold cursor-pointer"
              >
                حسناً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineBanner() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#8A5A10] text-white px-4 py-2.5 text-xs font-medium shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>وضع عدم الاتصال · المحتوى المحفوظ يعمل بصورة طبيعية</span>
    </div>
  );
}

// Natural Gemini TTS button with instant replay from memory/Cache API
export function TTSButton({ text, label = 'استماع', rate = 1 }: { text: string; label?: string; rate?: number }) {
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const stopRef = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    return () => {
      stopRef.current?.();
    };
  }, []);

  const handleClick = async () => {
    if (playing || loading) {
      stopRef.current?.();
      stopRef.current = null;
      setPlaying(false);
      setLoading(false);
      return;
    }
    const { speakInstant } = await import('../services/fastSpeech');
    setLoading(true);
    stopRef.current = speakInstant(text, {
      rate,
      onLoading: (l) => setLoading(l),
      onStart: () => {
        setLoading(false);
        setPlaying(true);
      },
      onEnd: () => {
        setLoading(false);
        setPlaying(false);
        stopRef.current = null;
      },
      onError: () => {
        setLoading(false);
        setPlaying(false);
        stopRef.current = null;
      },
    });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6C677]/40 px-2.5 py-1.5 text-xs font-medium text-[#071A31] dark:text-[#F3D992] hover:bg-[#E6C677]/12 transition-colors cursor-pointer"
    >
      {loading ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
      ) : playing ? (
        <Square className="w-3.5 h-3.5 fill-current" />
      ) : (
        <Volume2 className="w-3.5 h-3.5" />
      )}
      <span>{loading ? 'جارٍ التجهيز...' : playing ? 'إيقاف' : label}</span>
    </button>
  );
}

export function ResilientImage({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div
        className={`bg-gradient-to-br from-[#071A31] to-[#040F1E] flex items-center justify-center ${className}`}
        aria-label={alt}
      >
        <span className="text-[#E6C677] font-display text-xl">الدين الإسلامي</span>
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
