import React, { useEffect, useLayoutEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, X } from 'lucide-react';

export interface TourStep {
  targetId: string;
  title: string;
  description: string;
  hint?: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    targetId: 'tour-prayer',
    title: 'بطاقة الصلاة القادمة',
    description:
      'هذا هو مكان الصلاة القادمة والوقت المتبقي لها والتاريخ الهجري والميلادي.',
    hint: 'اضغط عليها في أي وقت لعرض مواقيت الصلوات الخمس كاملة وضبط الأذان والتوقيت الصيفي.',
  },
  {
    targetId: 'tour-sections',
    title: 'أقسام التطبيق — اسحب لرؤية الكل',
    description:
      'جميع الأقسام بنفس الحجم في شريط واحد قابل للسحب يمينًا ويسارًا: القرآن، الأذكار والأدعية، الاستماع، اسأل الشيخ، مواقيت الصلاة، الإذاعة المباشرة، القبلة، الختمة، الحديث، التجويد، والقصص.',
    hint: 'اسحب الشريط أو اضغط الأسهم الجانبية للوصول إلى باقي الأقسام.',
  },
  {
    targetId: 'tour-daily',
    title: 'هدف اليوم ومعلومة اليوم',
    description:
      'بطاقة هدف اليوم بها شريط إنجاز تفاعلي يُحفظ يوميًا، وتعرض معلومة اليوم المعلومة الإسلامية مع مصدرها الموثق.',
    hint: 'اضغط على «حدّد الإنجاز» لتحديث نسبة تقدمك اليومي.',
  },
  {
    targetId: 'tour-header-tools',
    title: 'التنبيهات والإعدادات',
    description:
      'من هنا يمكنك مراجعة تنبيهات الصلاة أو فتح الإعدادات لتغيير المدينة والخط والمظهر الليلي والنهاري.',
  },
  {
    targetId: 'tour-nav',
    title: 'شريط التنقل الرئيسي',
    description:
      'يمكنك من هنا التنقل السريع بين الرئيسية، القرآن الكريم، العبادة، المحتوى الإسلامي، وحسابك في أي لحظة.',
    hint: 'أصبح كل شيء جاهزًا، نتمنى لك تجربة مباركة وميسّرة.',
  },
];

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function findVisibleTarget(targetId: string): HTMLElement | null {
  const nodes = Array.from(
    document.querySelectorAll<HTMLElement>(`[data-tour-id="${targetId}"]`)
  );
  return (
    nodes.find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }) || null
  );
}

export function InteractiveGuide({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [vp, setVp] = useState({ w: 1024, h: 768 });

  const step = TOUR_STEPS[stepIdx];

  useEffect(() => {
    if (open) setStepIdx(0);
  }, [open]);

  const measure = () => {
    if (!open || !step) return;
    setVp({ w: window.innerWidth, h: window.innerHeight });
    const el = findVisibleTarget(step.targetId);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const pad = 6;
    setRect({
      top: Math.max(4, r.top - pad),
      left: Math.max(4, r.left - pad),
      width: Math.min(window.innerWidth - 8, r.width + pad * 2),
      height: Math.min(window.innerHeight - 8, r.height + pad * 2),
    });
  };

  useLayoutEffect(() => {
    if (!open || !step) return;
    const el = findVisibleTarget(step.targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    // Measure immediately and again after scroll settles
    measure();
    const t1 = setTimeout(measure, 220);
    const t2 = setTimeout(measure, 480);

    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, stepIdx]);

  if (!open || !step) return null;

  const isLast = stepIdx === TOUR_STEPS.length - 1;

  // Decide tooltip placement (below target if space allows, otherwise above)
  const cardWidth = Math.min(340, vp.w - 32);
  const spaceBelow = rect ? vp.h - (rect.top + rect.height) : vp.h;
  const placeAbove = rect ? spaceBelow < 230 && rect.top > 200 : false;

  const targetCenterX = rect ? rect.left + rect.width / 2 : vp.w / 2;
  const cardLeft = Math.max(
    16,
    Math.min(vp.w - cardWidth - 16, targetCenterX - cardWidth / 2)
  );

  // Clamp tooltip vertical position smoothly within viewport
  const cardTop = rect
    ? placeAbove
      ? Math.max(16, rect.top - 220)
      : Math.min(vp.h - 220, rect.top + rect.height + 26)
    : vp.h / 2 - 110;

  // Arrow horizontal coordinate relative to card
  const arrowX = Math.max(24, Math.min(cardWidth - 24, targetCenterX - cardLeft));

  return (
    <div
      className="fixed inset-0 z-[90]"
      role="dialog"
      aria-modal="true"
      aria-label="الدليل التعليمي التفاعلي"
    >
      {/* Dimmed backdrop with smooth cutout spotlight using box-shadow */}
      {rect ? (
        <div
          className="fixed rounded-2xl pointer-events-none transition-all duration-300 ease-out border-2 border-[#E6C677]"
          style={{
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            boxShadow: '0 0 0 9999px rgba(4, 18, 13, 0.78)',
          }}
        />
      ) : (
        <div className="fixed inset-0 bg-[#04120D]/78 pointer-events-none" />
      )}

      {/* Clickable shield so accidental taps outside don't break flow */}
      <div className="fixed inset-0" onClick={(e) => e.stopPropagation()} />

      {/* Tooltip Card with Crisp Pointing Arrow directly aimed at the highlighted element */}
      <div
        className="fixed transition-all duration-300 ease-out"
        style={{
          top: cardTop,
          left: cardLeft,
          width: cardWidth,
        }}
      >
        {/* Pointing Arrow (SVG pointer pointing UP toward target or DOWN toward target) */}
        {rect && !placeAbove && (
          <svg
            width="28"
            height="18"
            viewBox="0 0 28 18"
            className="absolute -top-[17px] pointer-events-none"
            style={{ left: arrowX - 14 }}
            aria-hidden="true"
          >
            <path d="M14 0L28 18H0L14 0Z" fill="#E6C677" />
            <path d="M14 3L25 18H3L14 3Z" fill="#071A31" />
          </svg>
        )}

        <div className="rounded-2xl bg-[#071A31] text-[#F4F2EC] border border-[#E6C677]/60 shadow-2xl p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] text-[#E6C677] font-medium tabular-nums">
                الدليل التعليمي · خطوة {stepIdx + 1} من {TOUR_STEPS.length}
              </p>
              <h3 className="text-lg font-display font-bold mt-0.5 leading-snug">
                {step.title}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="تخطي الدليل التعليمي"
              className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-white/70 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-sm text-white/90 leading-7">{step.description}</p>
          {step.hint && (
            <p className="text-xs text-[#E6C677]/90 leading-6">{step.hint}</p>
          )}

          {/* Step progress dots */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/12">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {TOUR_STEPS.map((_, i) => (
                <span
                  key={i}
                  className={`h-1.5 rounded-full transition-all ${
                    i === stepIdx ? 'w-5 bg-[#E6C677]' : 'w-1.5 bg-white/30'
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center gap-2">
              {stepIdx > 0 && (
                <button
                  type="button"
                  onClick={() => setStepIdx((i) => i - 1)}
                  className="px-3 py-1.5 rounded-lg border border-white/20 text-xs flex items-center gap-1 hover:bg-white/10 cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>السابق</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (isLast) onClose();
                  else setStepIdx((i) => i + 1);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#E6C677] text-[#040F1E] text-xs font-bold flex items-center gap-1 hover:bg-[#E6C677] cursor-pointer"
              >
                <span>{isLast ? 'ابدأ الاستخدام' : 'التالي'}</span>
                {!isLast && <ArrowLeft className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>

        {/* Pointing Arrow DOWN toward target (when card is above target) */}
        {rect && placeAbove && (
          <svg
            width="28"
            height="18"
            viewBox="0 0 28 18"
            className="absolute -bottom-[17px] pointer-events-none"
            style={{ left: arrowX - 14 }}
            aria-hidden="true"
          >
            <path d="M14 18L0 0H28L14 18Z" fill="#E6C677" />
            <path d="M14 15L3 0H25L14 15Z" fill="#071A31" />
          </svg>
        )}
      </div>
    </div>
  );
}
