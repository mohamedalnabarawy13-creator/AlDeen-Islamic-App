import React, { useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  BookText,
  Calendar,
  CalendarHeart,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  GraduationCap,
  Headphones,
  HeartHandshake,
  HelpCircle,
  Landmark,
  Library,
  Lightbulb,
  MessageSquare,
  Radio,
  Repeat,
  ScrollText,
  Search,
  Settings,
  Sparkles,
  Target,
  WifiOff,
} from 'lucide-react';
import { APP_ASSETS } from '../data/assets';
import { DAILY_CONTENT } from '../data/contentData';
import { getNextPrayerInfo } from '../services/prayerService';
import { storage } from '../services/storage';
import {
  AppScreen,
  KhatmaPlan,
  PrayerTimesData,
  SeasonalOccasion,
  UserSettings,
} from '../types/app';
import { ResilientImage } from './CommonUI';

interface HomeViewProps {
  settings: UserSettings;
  prayerData: PrayerTimesData | null;
  now: Date;
  khatma: KhatmaPlan | null;
  occasions: SeasonalOccasion[];
  onNavigate: (screen: AppScreen) => void;
  onToggleNotifications: () => void;
}

export function HomeView({
  settings,
  prayerData,
  now,
  occasions,
  onNavigate,
  onToggleNotifications,
}: HomeViewProps) {
  const nextPrayer = prayerData ? getNextPrayerInfo(prayerData.timings, now) : null;
  const dayIdx = now.getDate() % DAILY_CONTENT.length;
  const today = DAILY_CONTENT[dayIdx];
  const dateKey = useMemo(
    () => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
    [now]
  );

  const [goalProgress, setGoalProgress] = useState<number>(() =>
    storage.getDailyGoalProgress(dateKey)
  );
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const cycleGoalProgress = () => {
    const next = goalProgress >= 100 ? 0 : goalProgress >= 50 ? 100 : 50;
    setGoalProgress(next);
    storage.saveDailyGoalProgress(dateKey, next);
  };

  const scrollSections = (dir: 'start' | 'end') => {
    const el = carouselRef.current;
    if (!el) return;
    // In RTL, scrolling toward "end" (more items to the left) uses negative scrollLeft in modern browsers
    const amount = dir === 'end' ? -260 : 260;
    el.scrollBy({ left: amount, behavior: 'smooth' });
  };

  // ALL app sections displayed as uniform equal-size circular medallions in one scrollable strip
  const allSections: Array<{
    id: AppScreen;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'quran', label: 'القرآن الكريم', icon: BookOpen },
    { id: 'offline-hub', label: 'بدون نت', icon: WifiOff },
    { id: 'tasbeeh', label: 'السبحة', icon: Sparkles },
    { id: 'repeat', label: 'التكرار', icon: Repeat },
    { id: 'azkar', label: 'الأذكار والأدعية', icon: HeartHandshake },
    { id: 'quran-listen', label: 'الاستماع', icon: Headphones },
    { id: 'sheikh', label: 'اسأل الشيخ', icon: MessageSquare },
    { id: 'prayers', label: 'مواقيت الصلاة', icon: Landmark },
    { id: 'radio', label: 'الإذاعة المباشرة', icon: Radio },
    { id: 'qibla', label: 'القبلة', icon: Compass },
    { id: 'khatma', label: 'ختمة القرآن', icon: Target },
    { id: 'hadith', label: 'الحديث والسنة', icon: ScrollText },
    { id: 'learn-prayer', label: 'تعلم الصلاة', icon: BookText },
    { id: 'stories', label: 'القصص والسور', icon: Library },
    { id: 'tajweed', label: 'تعليم التجويد', icon: GraduationCap },
    { id: 'memorize', label: 'اختبار الحفظ', icon: HelpCircle },
    { id: 'encyclopedia', label: 'الموسوعة', icon: BookText },
    { id: 'search', label: 'البحث الشامل', icon: Search },
  ];

  const isGoalDone = goalProgress >= 100;

  return (
    <div className="space-y-4 sm:space-y-5 pb-6">
      {/* 1. Grand Illuminated Islamic Mosque Hero Sanctuary */}
      <section className="relative overflow-hidden rounded-[28px] border-2 border-[#C5A059]/60 bg-[#04281E] text-white shadow-xl min-h-[250px] sm:min-h-[300px] flex flex-col justify-between">
        <ResilientImage
          src={APP_ASSETS.heroMosque}
          alt="مسجد إسلامي مضاء عند الفجر مع انعكاس هادئ"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(3,28,21,0.52) 0%, rgba(4,34,26,0.28) 42%, rgba(3,24,18,0.88) 100%)',
          }}
        />
        <div className="relative px-4 pt-4 pb-6 sm:px-8 sm:pt-6 sm:pb-8 flex-1 flex flex-col justify-between">
          {/* Corner Circular Controls: Notifications (Right/Start) & Settings (Left/End) */}
          <div
            data-tour-id="tour-header-tools"
            className="w-full flex items-center justify-between"
          >
            <button
              type="button"
              onClick={onToggleNotifications}
              aria-label="التنبيهات"
              title="التنبيهات"
              className="w-11 h-11 rounded-full border border-[#DFC389]/75 bg-[#04241B]/65 backdrop-blur-sm text-[#F5DE9E] hover:bg-[#C5A059]/25 flex items-center justify-center transition-colors cursor-pointer shadow-sm"
            >
              <Bell className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              aria-label="الإعدادات"
              title="الإعدادات"
              className="w-11 h-11 rounded-full border border-[#DFC389]/75 bg-[#04241B]/65 backdrop-blur-sm text-[#F5DE9E] hover:bg-[#C5A059]/25 flex items-center justify-center transition-colors cursor-pointer shadow-sm"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>

          {/* Centered Mosque Emblem & App Title resting gracefully over the tranquil pool reflection */}
          <div className="flex flex-col items-center text-center pt-10 sm:pt-14 space-y-2">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full overflow-hidden border-2 border-[#F0D58B] shadow-[0_0_28px_rgba(240,213,139,0.4)] bg-[#04281E]">
              <img
                src={APP_ASSETS.appIcon}
                alt="شعار المسجد"
                className="w-full h-full object-cover"
              />
            </div>
            <h1 className="text-4xl sm:text-5xl font-display font-bold text-[#F5DE9E] tracking-wide drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]">
              الدين الإسلامي
            </h1>
            <p className="text-xs sm:text-base text-white/95 font-medium drop-shadow">
              {settings.name
                ? `السلام عليكم يا ${settings.name} · رفيقك للقرآن والعبادة والمعرفة`
                : 'رفيقك للقرآن والعبادة والمعرفة'}
            </p>
          </div>
        </div>
      </section>

      {/* 2. Unified Prayer Countdown + Gregorian/Hijri Date Strip */}
      <button
        type="button"
        data-tour-id="tour-prayer"
        onClick={() => onNavigate('prayers')}
        className="w-full rounded-2xl border border-[#C5A059]/70 bg-gradient-to-l from-[#063225] via-[#04281E] to-[#063225] text-white px-4 py-3.5 sm:px-7 sm:py-4 flex items-center justify-between gap-3 sm:gap-6 hover:border-[#E5C678] transition-colors cursor-pointer shadow-sm"
      >
        {/* Next Prayer (Right/Start in RTL) */}
        <div className="flex items-center gap-3 text-right min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#C5A059]/15 border border-[#C5A059]/35 text-[#E8CA7E] flex items-center justify-center shrink-0">
            <Landmark className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-[#DFC389]/90 leading-tight">
              الصلاة القادمة · {prayerData?.cityName || 'القاهرة'}
            </p>
            <p className="text-lg sm:text-2xl font-display font-bold leading-snug">
              {nextPrayer ? nextPrayer.name : 'الفجر'}
            </p>
            <p className="text-xs sm:text-sm font-semibold text-[#F0D58B] tabular-nums flex items-center gap-1" dir="ltr">
              <span>{nextPrayer ? nextPrayer.remainingText : '--:--:--'}</span>
              <Clock className="w-3.5 h-3.5 text-[#DFC389]" />
            </p>
          </div>
        </div>

        <span className="h-12 w-px bg-[#C5A059]/40 shrink-0" aria-hidden="true" />

        {/* Date (Left/End in RTL) */}
        <div className="flex items-center gap-2.5 sm:gap-3 text-right min-w-0">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-white truncate">
              {prayerData?.gregorianLabel || 'جارٍ التحديث...'}
            </p>
            <p className="text-[11px] sm:text-xs text-[#E3C884] truncate mt-0.5">
              {prayerData?.hijriLabel || 'التقويم الهجري'}
            </p>
          </div>
          <Calendar className="w-5 h-5 sm:w-6 sm:h-6 text-[#E8CA7E] shrink-0 hidden xs:block sm:block" />
        </div>
      </button>

      {/* Optional Automatic Seasonal Islamic Occasion Banner (only within 10 days of a real occasion) */}
      {occasions.length > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('seasonal')}
          className="w-full text-right rounded-2xl p-4 bg-[#F6F0E1] dark:bg-[#132920] border border-[#C5A059]/50 flex items-center justify-between gap-4 hover:border-[#C5A059] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#064E3B] text-[#E8CA7E] flex items-center justify-center shrink-0">
              <CalendarHeart className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-[#8A6721] dark:text-[#DFC389]">
                {occasions[0].isActiveNow
                  ? 'مناسبة إسلامية جارية الآن'
                  : `متبقٍ ${occasions[0].daysUntil} أيام`}
              </p>
              <p className="text-sm sm:text-base font-display font-bold truncate">{occasions[0].title}</p>
            </div>
          </div>
          <span className="text-xs font-medium text-[#064E3B] dark:text-[#DFC389] whitespace-nowrap shrink-0">
            افتح القسم
          </span>
        </button>
      )}

      {/* 3. Horizontally Scrollable Uniform Circular Sections Strip */}
      <section data-tour-id="tour-sections" aria-label="أقسام التطبيق" className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-[#064E3B] dark:text-[#E8CA7E]">
              أقسام التطبيق
            </h2>
            <span className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
              اسحب لاستعراض الكل
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollSections('start')}
              aria-label="التمرير لليمين"
              className="w-8 h-8 rounded-full border border-[#C5A059]/45 text-[#064E3B] dark:text-[#E8CA7E] hover:bg-[#C5A059]/15 flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollSections('end')}
              aria-label="التمرير لليسار"
              className="w-8 h-8 rounded-full border border-[#C5A059]/45 text-[#064E3B] dark:text-[#E8CA7E] hover:bg-[#C5A059]/15 flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          ref={carouselRef}
          className="flex items-start gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar py-1.5 px-0.5"
        >
          {allSections.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="snap-start flex flex-col items-center gap-2 shrink-0 w-[78px] sm:w-[88px] group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A059] rounded-2xl py-1"
              >
                <span className="w-[66px] h-[66px] sm:w-[74px] sm:h-[74px] rounded-full shrink-0 border-2 border-[#C5A059]/80 bg-gradient-to-b from-[#083B2C] to-[#04241B] text-[#EED083] flex items-center justify-center shadow-sm transition-transform duration-200 group-hover:scale-105 group-hover:border-[#F0D58B]">
                  <Icon className="w-7 h-7 sm:w-8 sm:h-8 stroke-[1.75]" />
                </span>
                <span className="text-[11px] sm:text-xs font-semibold text-center text-[#122B22] dark:text-[#E8EFEA] leading-tight line-clamp-2 w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Daily Goal Card & Daily Info Card ONLY (inspired directly by reference design) */}
      <div
        data-tour-id="tour-daily"
        className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch"
      >
        {/* Daily Goal Card */}
        <article className="relative overflow-hidden rounded-2xl border border-[#C5A059]/70 bg-[#04281E] text-white min-h-[168px] flex flex-col justify-between shadow-sm">
          <ResilientImage
            src={APP_ASSETS.goalQuranStand}
            alt="مصحف شريف على حامل خشبي"
            className="absolute inset-y-0 left-0 w-3/5 sm:w-1/2 h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-[#04281E] via-[#04281E]/88 to-[#04281E]/25" />

          {/* Corner Gold Title Ribbon */}
          <div className="relative flex justify-start">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-bl-2xl bg-gradient-to-l from-[#E5C678] to-[#BC9140] text-[#05241B] font-display font-bold text-base sm:text-lg shadow-sm">
              <Target className="w-5 h-5 shrink-0" />
              <span>هدف اليوم</span>
            </div>
          </div>

          <div className="relative px-5 pb-4 pt-3 space-y-4">
            <p className="text-base sm:text-xl font-bold leading-relaxed max-w-[68%]">
              {today.goal}
            </p>

            {/* Interactive Completion Progress Bar */}
            <div className="flex items-center gap-3 max-w-[92%] sm:max-w-[76%]">
              <button
                type="button"
                onClick={cycleGoalProgress}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer px-2.5 py-1.5 rounded-lg border transition-colors ${
                  isGoalDone
                    ? 'bg-[#C5A059] border-[#E5C678] text-[#05241B]'
                    : 'bg-[#063225]/90 border-[#C5A059]/60 text-[#F0D58B] hover:bg-[#C5A059]/20'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{isGoalDone ? 'تم الإنجاز' : goalProgress > 0 ? 'جارٍ الإنجاز' : 'حدّد الإنجاز'}</span>
              </button>

              <button
                type="button"
                onClick={cycleGoalProgress}
                aria-label="تحديث نسبة إنجاز هدف اليوم"
                className="flex-1 h-3 rounded-full bg-[#0A3B2D] border border-[#C5A059]/45 overflow-hidden cursor-pointer"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-l from-[#F0D58B] to-[#C5A059] transition-all duration-300"
                  style={{ width: `${goalProgress}%` }}
                />
              </button>
              <span className="text-[11px] text-[#E5C678] tabular-nums shrink-0">
                {goalProgress}%
              </span>
            </div>
          </div>
        </article>

        {/* Daily Info Card */}
        <article className="relative overflow-hidden rounded-2xl border border-[#C5A059]/70 bg-[#04281E] text-white min-h-[168px] flex flex-col justify-between shadow-sm">
          <ResilientImage
            src={APP_ASSETS.infoMosqueSunset}
            alt="مسجد وقت الغروب"
            className="absolute inset-0 w-full h-full object-cover object-left"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-[#04281E]/96 via-[#04281E]/78 to-transparent" />

          {/* Corner Gold Title Ribbon */}
          <div className="relative flex justify-start">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-bl-2xl bg-gradient-to-l from-[#E5C678] to-[#BC9140] text-[#05241B] font-display font-bold text-base sm:text-lg shadow-sm">
              <Lightbulb className="w-5 h-5 shrink-0" />
              <span>معلومة اليوم</span>
            </div>
          </div>

          <div className="relative px-5 pb-5 pt-3 space-y-2">
            <p className="text-base sm:text-lg font-semibold leading-8 max-w-[74%]">
              {today.info}
            </p>
            <p className="text-xs text-[#DFC389]/90 max-w-[74%]">
              — {today.infoSource}
            </p>
          </div>
        </article>
      </div>
    </div>
  );
}
