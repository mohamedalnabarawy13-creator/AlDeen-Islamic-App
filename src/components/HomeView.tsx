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
    () =>
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
        now.getDate()
      ).padStart(2, '0')}`,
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
    const amount = dir === 'end' ? -260 : 260;
    el.scrollBy({ left: amount, behavior: 'smooth' });
  };

  // ALL app sections displayed as uniform equal-size circular gold-bordered medallions
  const allSections: Array<{
    id: AppScreen;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'quran', label: 'القرآن الكريم', icon: BookOpen },
    { id: 'azkar', label: 'الأذكار', icon: Sparkles },
    { id: 'hadith', label: 'الحديث والسنة', icon: ScrollText },
    { id: 'quran-listen', label: 'الاستماع', icon: Headphones },
    { id: 'sheikh', label: 'اسأل الشيخ', icon: MessageSquare },
    { id: 'prayers', label: 'مواقيت الصلاة', icon: Landmark },
    { id: 'offline-hub', label: 'بدون نت', icon: WifiOff },
    { id: 'tasbeeh', label: 'السبحة', icon: HeartHandshake },
    { id: 'repeat', label: 'التكرار', icon: Repeat },
    { id: 'radio', label: 'الإذاعة المباشرة', icon: Radio },
    { id: 'qibla', label: 'القبلة', icon: Compass },
    { id: 'khatma', label: 'ختمة القرآن', icon: Target },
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
      {/* 1. Starry Midnight Navy Mosque Hero matching reference design */}
      <section className="relative overflow-hidden rounded-[28px] border border-[#E6C677]/40 bg-[#040F1E] text-white shadow-[0_24px_50px_-20px_rgba(0,0,0,0.85)] min-h-[255px] sm:min-h-[310px] flex flex-col justify-between">
        <ResilientImage
          src={APP_ASSETS.heroMosque}
          alt="مسجد إسلامي مضاء ليلاً تحت الهلال مع انعكاس الماء"
          className="absolute inset-0 w-full h-full object-cover object-center"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(4,15,30,0.68) 0%, rgba(4,15,30,0.18) 46%, rgba(4,15,30,0.86) 100%)',
          }}
        />
        <div className="relative px-4 pt-4 pb-6 sm:px-8 sm:pt-6 sm:pb-8 flex-1 flex flex-col justify-between">
          {/* Top Bar: Corner Circular Gold-Bordered Notifications & Settings + Centered Title */}
          <div
            data-tour-id="tour-header-tools"
            className="w-full flex items-start justify-between gap-2"
          >
            <button
              type="button"
              onClick={onToggleNotifications}
              aria-label="التنبيهات"
              title="التنبيهات"
              className="w-11 h-11 rounded-full border border-[#E6C677]/75 bg-[#040F1E]/55 backdrop-blur-md text-[#F3D992] hover:bg-[#E6C677]/20 flex items-center justify-center transition-colors cursor-pointer shadow-md shrink-0"
            >
              <Bell className="w-5 h-5" />
            </button>

            <div className="flex flex-col items-center text-center pt-1 space-y-1.5 flex-1 min-w-0">
              <h1 className="text-3xl sm:text-5xl font-display font-bold text-[#F3D992] tracking-wide drop-shadow-[0_2px_14px_rgba(0,0,0,0.8)] leading-tight">
                الدين الإسلامي
              </h1>
              <p className="text-xs sm:text-sm text-white/95 font-medium drop-shadow">
                {settings.name
                  ? `أهلًا يا ${settings.name} · رفيقك للقرآن والعبادة والمعرفة`
                  : 'رفيقك للقرآن والعبادة والمعرفة'}
              </p>
              <div className="ornate-gold-divider w-44 sm:w-64 pt-0.5" aria-hidden="true">
                <Sparkles className="w-3.5 h-3.5 text-[#F3D992] shrink-0" />
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('settings')}
              aria-label="الإعدادات"
              title="الإعدادات"
              className="w-11 h-11 rounded-full border border-[#E6C677]/75 bg-[#040F1E]/55 backdrop-blur-md text-[#F3D992] hover:bg-[#E6C677]/20 flex items-center justify-center transition-colors cursor-pointer shadow-md shrink-0"
            >
              <Settings className="w-5 h-5" />
            </button>
          </div>

          <div className="h-16 sm:h-24" aria-hidden="true" />
        </div>
      </section>

      {/* 2. Glassmorphic Dark-Navy Unified Prayer Countdown + Date Card */}
      <button
        type="button"
        data-tour-id="tour-prayer"
        onClick={() => onNavigate('prayers')}
        className="w-full rounded-[22px] navy-glass-card text-white px-4 py-3.5 sm:px-7 sm:py-4 flex items-center justify-between gap-3 sm:gap-6 hover:border-[#F3D992]/80 transition-colors cursor-pointer"
      >
        {/* Next Prayer (Right/Start in RTL) */}
        <div className="flex items-center gap-3 text-right min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[#E6C677]/12 border border-[#E6C677]/40 text-[#F3D992] flex items-center justify-center shrink-0">
            <Landmark className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs text-[#E6C677]/90 leading-tight">
              الصلاة القادمة · {prayerData?.cityName || 'القاهرة'}
            </p>
            <p className="text-lg sm:text-2xl font-display font-bold leading-snug text-[#F3D992]">
              {nextPrayer ? nextPrayer.name : 'الفجر'}
            </p>
            <p
              className="text-xs sm:text-sm font-bold text-[#F3D992] tabular-nums flex items-center gap-1"
              dir="ltr"
            >
              <span>{nextPrayer ? nextPrayer.remainingText : '--:--:--'}</span>
              <Clock className="w-3.5 h-3.5 text-[#E6C677]" />
            </p>
          </div>
        </div>

        <span className="h-12 w-px bg-[#E6C677]/45 shrink-0" aria-hidden="true" />

        {/* Date (Left/End in RTL) */}
        <div className="flex items-center gap-2.5 sm:gap-3 text-right min-w-0">
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-semibold text-white truncate">
              {prayerData?.gregorianLabel || 'جارٍ التحديث...'}
            </p>
            <p className="text-[11px] sm:text-xs text-[#E6C677] truncate mt-0.5">
              {prayerData?.hijriLabel || 'التقويم الهجري'}
            </p>
          </div>
          <Calendar className="w-5 h-5 sm:w-6 sm:h-6 text-[#F3D992] shrink-0 hidden sm:block" />
        </div>
      </button>

      {/* Optional Automatic Seasonal Islamic Occasion Banner */}
      {occasions.length > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('seasonal')}
          className="w-full text-right rounded-2xl p-4 bg-[#EDF1F7] dark:bg-[#071A31] border border-[#E6C677]/45 flex items-center justify-between gap-4 hover:border-[#F3D992] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-[#0B2442] border border-[#E6C677]/60 text-[#F3D992] flex items-center justify-center shrink-0">
              <CalendarHeart className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs text-[#9A7422] dark:text-[#E6C677]">
                {occasions[0].isActiveNow
                  ? 'مناسبة إسلامية جارية الآن'
                  : `متبقٍ ${occasions[0].daysUntil} أيام`}
              </p>
              <p className="text-sm sm:text-base font-display font-bold truncate">
                {occasions[0].title}
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#071A31] dark:text-[#F3D992] whitespace-nowrap shrink-0">
            افتح القسم
          </span>
        </button>
      )}

      {/* 3. Uniform Circular Gold-Bordered Sections Carousel (Swipe Left for All Sections) */}
      <section data-tour-id="tour-sections" aria-label="أقسام التطبيق" className="space-y-1.5">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-[#071A31] dark:text-[#F3D992]">
              أقسام التطبيق
            </h2>
            <span className="text-[11px] text-[#516278] dark:text-[#9BB0CA]">
              اسحب لاستعراض الكل
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollSections('start')}
              aria-label="التمرير لليمين"
              className="w-8 h-8 rounded-full border border-[#E6C677]/50 text-[#071A31] dark:text-[#F3D992] hover:bg-[#E6C677]/15 flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollSections('end')}
              aria-label="التمرير لليسار"
              className="w-8 h-8 rounded-full border border-[#E6C677]/50 text-[#071A31] dark:text-[#F3D992] hover:bg-[#E6C677]/15 flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          ref={carouselRef}
          className="flex items-start gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar py-2 px-0.5"
        >
          {allSections.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="snap-start flex flex-col items-center gap-2 shrink-0 w-[74px] sm:w-[86px] group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E6C677] rounded-2xl py-1"
              >
                <span className="w-[62px] h-[62px] sm:w-[70px] sm:h-[70px] rounded-full shrink-0 border-[1.5px] border-[#E6C677]/85 bg-gradient-to-b from-[#0C2A4D] to-[#051427] text-[#F3D992] flex items-center justify-center shadow-[0_8px_18px_-6px_rgba(0,0,0,0.65)] transition-transform duration-200 group-hover:scale-105 group-hover:border-[#F3D992]">
                  <Icon className="w-6 h-6 sm:w-7 sm:h-7 stroke-[1.7]" />
                </span>
                <span className="text-[11px] sm:text-xs font-semibold text-center text-[#0B1F3A] dark:text-white/92 leading-tight line-clamp-2 w-full">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. Two Horizontal Full-Width Cards with Gold Corner Ribbon Tabs */}
      <div
        data-tour-id="tour-daily"
        className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch"
      >
        {/* Daily Goal Card */}
        <article className="relative overflow-hidden rounded-[22px] border border-[#E6C677]/55 bg-[#071A31] text-white min-h-[168px] flex flex-col justify-between shadow-[0_18px_38px_-18px_rgba(0,0,0,0.75)]">
          <ResilientImage
            src={APP_ASSETS.goalQuranStand}
            alt="مصحف شريف أزرق ومذهب على حامل خشبي"
            className="absolute inset-y-0 left-0 w-3/5 sm:w-[54%] h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-[#071A31] via-[#071A31]/82 to-transparent" />

          {/* Corner Champagne-Gold Ribbon */}
          <div className="relative flex justify-start">
            <div className="navy-gold-ribbon inline-flex items-center gap-2 px-5 py-1.5 rounded-bl-[18px] font-display font-bold text-base sm:text-lg">
              <Target className="w-5 h-5 shrink-0" />
              <span>هدف اليوم</span>
            </div>
          </div>

          <div className="relative px-5 pb-4 pt-3 space-y-4">
            <p className="text-base sm:text-xl font-bold leading-relaxed max-w-[66%]">
              {today.goal}
            </p>

            {/* Interactive Completion Progress Bar */}
            <div className="flex items-center gap-3 max-w-[94%] sm:max-w-[78%]">
              <button
                type="button"
                onClick={cycleGoalProgress}
                className={`inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer px-3 py-1.5 rounded-full border transition-colors ${
                  isGoalDone
                    ? 'bg-gradient-to-l from-[#F3D992] to-[#C8A24D] border-[#F3D992] text-[#061527]'
                    : 'bg-[#040F1E]/75 border-[#E6C677]/65 text-[#F3D992] hover:bg-[#E6C677]/15'
                }`}
              >
                <Check className="w-3.5 h-3.5" />
                <span>
                  {isGoalDone
                    ? 'تم الإنجاز'
                    : goalProgress > 0
                    ? 'جارٍ الإنجاز'
                    : 'تم الإنجاز'}
                </span>
              </button>

              <button
                type="button"
                onClick={cycleGoalProgress}
                aria-label="تحديث نسبة إنجاز هدف اليوم"
                className="flex-1 h-3 rounded-full bg-[#0D2847] border border-[#E6C677]/45 overflow-hidden cursor-pointer"
              >
                <div
                  className="h-full rounded-full bg-gradient-to-l from-[#F3D992] to-[#C8A24D] transition-all duration-300"
                  style={{ width: `${Math.max(goalProgress, 0)}%` }}
                />
              </button>
              <span className="text-[11px] text-[#F3D992] tabular-nums shrink-0">
                {goalProgress}%
              </span>
            </div>
          </div>
        </article>

        {/* Daily Info Card */}
        <article className="relative overflow-hidden rounded-[22px] border border-[#E6C677]/55 bg-[#071A31] text-white min-h-[168px] flex flex-col justify-between shadow-[0_18px_38px_-18px_rgba(0,0,0,0.75)]">
          <ResilientImage
            src={APP_ASSETS.infoMosqueSunset}
            alt="مسجد مضاء وقت الغسق مع انعكاس الماء"
            className="absolute inset-0 w-full h-full object-cover object-left"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-[#071A31]/96 via-[#071A31]/76 to-transparent" />

          {/* Corner Champagne-Gold Ribbon */}
          <div className="relative flex justify-start">
            <div className="navy-gold-ribbon inline-flex items-center gap-2 px-5 py-1.5 rounded-bl-[18px] font-display font-bold text-base sm:text-lg">
              <Lightbulb className="w-5 h-5 shrink-0" />
              <span>معلومة اليوم</span>
            </div>
          </div>

          <div className="relative px-5 pb-5 pt-3 space-y-2">
            <p className="text-base sm:text-lg font-semibold leading-8 max-w-[74%]">
              {today.info}
            </p>
            <p className="text-xs text-[#F3D992] max-w-[74%]">
              — {today.infoSource}
            </p>
          </div>
        </article>
      </div>
    </div>
  );
}
