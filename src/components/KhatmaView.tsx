import React, { useState } from 'react';
import { Bell, BookOpen, CheckCircle2, PauseCircle, RotateCcw } from 'lucide-react';
import { getKhatmaRangeForDay } from '../services/quranService';
import { KhatmaPlan } from '../types/app';
import { PageHeader } from './CommonUI';

interface KhatmaViewProps {
  khatma: KhatmaPlan | null;
  lastMushafPage?: number;
  bookmarkPage?: number;
  onSaveKhatma: (plan: KhatmaPlan | null) => void;
  onOpenMushafPage: (page: number) => void;
  onBack?: () => void;
}

const PRESET_DAYS = [7, 10, 15, 20, 30];

export function KhatmaView({
  khatma,
  lastMushafPage = 1,
  bookmarkPage,
  onSaveKhatma,
  onOpenMushafPage,
  onBack,
}: KhatmaViewProps) {
  const resumePage = bookmarkPage || lastMushafPage || 1;
  const [setupStep, setSetupStep] = useState<'days' | 'reminder'>('days');
  const [chosenDays, setChosenDays] = useState(30);
  const [customDays, setCustomDays] = useState('');
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [reminderTime, setReminderTime] = useState('20:00');
  const [showPostWirdDua, setShowPostWirdDua] = useState(false);

  const createPlan = (enableReminder: boolean) => {
    const plan: KhatmaPlan = {
      id: `khatma-${Date.now()}`,
      totalDays: Math.max(1, Math.min(365, chosenDays)),
      startDate: new Date().toISOString(),
      reminderEnabled: enableReminder,
      reminderTime,
      completedDays: [],
      currentDay: 1,
      active: true,
    };
    onSaveKhatma(plan);
  };

  if (!khatma) {
    return (
      <div className="space-y-6 pb-10 max-w-2xl mx-auto">
        <PageHeader
          title="ختمة القرآن الكريم"
          subtitle="قسّم المصحف تلقائيًا إلى ورد يومي ميسّر"
          onBack={onBack}
        />

        {/* Direct one-tap resume reading from saved/bookmarked page */}
        <button
          type="button"
          onClick={() => onOpenMushafPage(resumePage)}
          className="w-full min-h-[54px] px-5 rounded-2xl bg-gradient-to-l from-[#064E3B] to-[#0A5A44] border border-[#C5A059]/60 text-[#F5DE9E] font-display font-bold text-base flex items-center justify-center gap-2 shadow-md cursor-pointer hover:brightness-110"
        >
          <BookOpen className="w-5 h-5" />
          <span>
            {bookmarkPage
              ? `متابعة القراءة من علامة الوقوف (صفحة ${bookmarkPage})`
              : `ابدأ القراءة من آخر صفحة (صفحة ${resumePage})`}
          </span>
        </button>

        {setupStep === 'days' ? (
          <div className="rounded-2xl p-6 bg-white dark:bg-[#0F231C] border border-[#064E3B]/12 dark:border-white/12 space-y-5">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-[#064E3B] dark:text-[#DFC389]">
              في كم يوم تحب تختم القرآن الكريم؟
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {PRESET_DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setChosenDays(d);
                    setCustomDays('');
                  }}
                  className={`p-4 rounded-xl border text-center cursor-pointer transition-colors ${
                    chosenDays === d && !customDays
                      ? 'border-[#064E3B] bg-[#064E3B] text-white'
                      : 'border-[#064E3B]/15 dark:border-white/15 hover:border-[#064E3B]/50'
                  }`}
                >
                  <span className="text-2xl font-bold tabular-nums">{d}</span>
                  <span className="block text-xs mt-1">
                    {d === 7 || d === 10 ? 'أيام' : 'يومًا'} · ~{Math.ceil(604 / d)} ص/يوم
                  </span>
                </button>
              ))}
              <div className="p-3 rounded-xl border border-[#064E3B]/15 dark:border-white/15 flex flex-col justify-center">
                <label className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] mb-1">مدة مخصصة</label>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={customDays}
                  onChange={(e) => {
                    setCustomDays(e.target.value);
                    const n = Number(e.target.value);
                    if (n >= 1 && n <= 365) setChosenDays(n);
                  }}
                  placeholder="مثال: 60"
                  className="w-full rounded-lg border border-[#064E3B]/20 dark:border-white/20 bg-transparent px-2.5 py-1.5 text-sm text-center tabular-nums"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSetupStep('reminder')}
              className="w-full min-h-[46px] rounded-xl bg-[#064E3B] text-white font-medium text-sm cursor-pointer hover:bg-[#043326]"
            >
              التالي ({chosenDays} يومًا)
            </button>
          </div>
        ) : (
          <div className="rounded-2xl p-6 bg-white dark:bg-[#0F231C] border border-[#064E3B]/12 dark:border-white/12 space-y-5">
            <div className="flex items-center gap-3 text-[#064E3B] dark:text-[#DFC389]">
              <Bell className="w-6 h-6" />
              <h2 className="text-xl font-display font-bold">هل تريد تذكيرًا يوميًا بموعد القراءة؟</h2>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setReminderEnabled(true)}
                className={`p-4 rounded-xl border text-sm font-medium cursor-pointer ${
                  reminderEnabled
                    ? 'border-[#064E3B] bg-[#064E3B]/10 text-[#064E3B] dark:text-[#DFC389]'
                    : 'border-[#064E3B]/15 dark:border-white/15'
                }`}
              >
                نعم، ذكّرني يوميًا
              </button>
              <button
                type="button"
                onClick={() => setReminderEnabled(false)}
                className={`p-4 rounded-xl border text-sm font-medium cursor-pointer ${
                  !reminderEnabled
                    ? 'border-[#064E3B] bg-[#064E3B]/10 text-[#064E3B] dark:text-[#DFC389]'
                    : 'border-[#064E3B]/15 dark:border-white/15'
                }`}
              >
                لا، بدون تذكير
              </button>
            </div>
            {reminderEnabled && (
              <div className="space-y-1.5">
                <label className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">موعد التذكير اليومي</label>
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="w-full rounded-xl border border-[#064E3B]/20 dark:border-white/20 bg-transparent px-4 py-2.5 text-sm tabular-nums"
                />
              </div>
            )}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setSetupStep('days')}
                className="min-h-[46px] px-5 rounded-xl border border-[#064E3B]/20 dark:border-white/20 text-sm cursor-pointer"
              >
                السابق
              </button>
              <button
                type="button"
                onClick={() => createPlan(reminderEnabled)}
                className="flex-1 min-h-[46px] rounded-xl bg-[#064E3B] text-white text-sm font-medium cursor-pointer"
              >
                بدء الختمة المباركة
              </button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const percent = Math.round((khatma.completedDays.length / khatma.totalDays) * 100);
  const currentRange = getKhatmaRangeForDay(khatma.currentDay, khatma.totalDays);

  const markDayComplete = (dayNum: number) => {
    const already = khatma.completedDays.includes(dayNum);
    const nextDone = already
      ? khatma.completedDays.filter((d) => d !== dayNum)
      : [...khatma.completedDays, dayNum].sort((a, b) => a - b);
    const nextCurrent =
      !already && dayNum < khatma.totalDays ? dayNum + 1 : dayNum;
    onSaveKhatma({
      ...khatma,
      completedDays: nextDone,
      currentDay: nextCurrent,
    });
    if (!already) setShowPostWirdDua(true);
  };

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="ختمة القرآن الكريم"
        subtitle={`خطة ${khatma.totalDays} يومًا · نسبة الإنجاز ${percent}%`}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={() => onSaveKhatma({ ...khatma, active: !khatma.active })}
            className="px-3 py-2 rounded-xl border border-[#064E3B]/20 dark:border-white/20 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <PauseCircle className="w-4 h-4" />
            <span>{khatma.active ? 'إيقاف مؤقت' : 'استئناف'}</span>
          </button>
        }
      />

      {/* Active Progress Card */}
      <div className="rounded-2xl p-5 sm:p-6 bg-white dark:bg-[#0F231C] border border-[#064E3B]/12 dark:border-white/12 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs text-[#8A6721] dark:text-[#DFC389]">
              ورد اليوم {khatma.currentDay} · {khatma.reminderEnabled ? `تذكير ${khatma.reminderTime}` : 'دون تذكير'}
            </p>
            <h2 className="text-2xl font-display font-bold mt-1">
              من صفحة {currentRange.startPage} إلى صفحة {currentRange.endPage}
            </h2>
            <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] mt-0.5">
              {currentRange.pagesCount} صفحات · جزء {currentRange.startJuz}
              {currentRange.endJuz !== currentRange.startJuz ? ` – ${currentRange.endJuz}` : ''}
            </p>
          </div>
          <div className="text-left">
            <span className="text-3xl font-bold tabular-nums text-[#064E3B] dark:text-[#DFC389]">
              {percent}%
            </span>
            <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
              أُنجز {khatma.completedDays.length} · متبقٍ {khatma.totalDays - khatma.completedDays.length}
            </p>
          </div>
        </div>

        <div className="h-2.5 rounded-full bg-[#064E3B]/10 dark:bg-white/10 overflow-hidden">
          <div className="h-full bg-[#064E3B] dark:bg-[#C5A059] transition-all" style={{ width: `${percent}%` }} />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onOpenMushafPage(resumePage)}
            className="px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#064E3B] to-[#0A5A44] border border-[#C5A059]/60 text-[#F5DE9E] text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>
              {bookmarkPage
                ? `متابعة من علامة الوقوف (ص ${bookmarkPage})`
                : `اقرأ من موضعك الحالي (ص ${resumePage})`}
            </span>
          </button>
          <button
            type="button"
            onClick={() => onOpenMushafPage(currentRange.startPage)}
            className="px-4 py-2.5 rounded-xl bg-[#064E3B]/10 dark:bg-white/10 text-[#064E3B] dark:text-[#DFC389] text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <span>بداية ورد اليوم (ص {currentRange.startPage})</span>
          </button>
          <button
            type="button"
            onClick={() => markDayComplete(khatma.currentDay)}
            className="px-4 py-2.5 rounded-xl border border-emerald-600/40 text-emerald-800 dark:text-emerald-300 text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>إتمام ورد اليوم {khatma.currentDay}</span>
          </button>
          <button
            type="button"
            onClick={() => onSaveKhatma(null)}
            className="px-4 py-2.5 rounded-xl border border-[#064E3B]/20 dark:border-white/20 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>ختمة جديدة / تعديل المدة</span>
          </button>
        </div>
      </div>

      {/* Post-Wird Azkar & Dua (explicitly distinguishes authentic Sunnah vs general dua!) */}
      {showPostWirdDua && (
        <div className="rounded-2xl p-5 bg-[#F6F0E1] dark:bg-[#172A22] border border-[#C5A059]/45 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-display font-bold text-[#064E3B] dark:text-[#DFC389]">
              أذكار ودعاء بعد إتمام الورد
            </h3>
            <button
              type="button"
              onClick={() => setShowPostWirdDua(false)}
              className="text-xs underline cursor-pointer"
            >
              إخفاء
            </button>
          </div>
          <div className="space-y-2 text-sm leading-7">
            <p>
              <strong>ثابت من السنة (كفارة المجلس):</strong> «سُبْحَانَكَ اللَّهُمَّ وَبِحَمْدِكَ، أَشْهَدُ أَنْ لَا إِلَهَ إِلَّا أَنْتَ، أَسْتَغْفِرُكَ وَأَتُوبُ إِلَيْكَ» — ثبت عن عائشة رضي الله عنها في النسائي.
            </p>
            <p>
              <strong>دعاء عام (غير مخصوص بلفظ ثابت عن النبي ﷺ بعد الختم):</strong> «اللهم اجعل القرآن العظيم ربيع قلوبنا ونور صدورنا وجلاء أحزاننا، وعلّمنا منه ما جهلنا وذكّرنا منه ما نُسّينا، وارزقنا تلاوته آناء الليل وأطراف النهار على الوجه الذي يرضيك عنا».
            </p>
          </div>
        </div>
      )}

      {/* Daily Schedule List */}
      <div className="rounded-2xl bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 divide-y divide-[#064E3B]/8 dark:divide-white/8">
        {Array.from({ length: khatma.totalDays }, (_, i) => i + 1).map((d) => {
          const range = getKhatmaRangeForDay(d, khatma.totalDays);
          const done = khatma.completedDays.includes(d);
          return (
            <div key={d} className="px-4 py-3 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => markDayComplete(d)}
                className="flex items-center gap-3 text-right cursor-pointer min-w-0"
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border ${
                    done
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'border-[#064E3B]/25 dark:border-white/25'
                  }`}
                >
                  {done && <CheckCircle2 className="w-4 h-4" />}
                </span>
                <div className="min-w-0">
                  <p className={`text-sm font-semibold ${done ? 'line-through opacity-65' : ''}`}>
                    اليوم {d} · جزء {range.startJuz}
                  </p>
                  <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] tabular-nums">
                    ابدأ ص {range.startPage} — انتهِ ص {range.endPage} ({range.pagesCount} ص)
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onOpenMushafPage(range.startPage)}
                className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 dark:border-white/20 text-xs shrink-0 cursor-pointer hover:bg-[#064E3B]/5"
              >
                فتح بالمصحف
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
