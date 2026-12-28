import React, { useEffect, useState } from 'react';
import {
  Bell,
  BellOff,
  BookOpen,
  CalendarHeart,
  CheckCircle2,
  Clock,
  Compass,
  HeartHandshake,
  MapPin,
  Repeat,
  Volume2,
} from 'lucide-react';
import { APP_ASSETS } from '../data/assets';
import { getCityById } from '../data/cities';
import { WORSHIP_GUIDES, WorshipGuide } from '../data/worshipData';
import {
  calculateQiblaBearing,
  formatTimeArabic12h,
  getDistanceToKaabaKm,
  getNextPrayerInfo,
  OBLIGATORY_PRAYERS,
  PRAYER_LABELS,
} from '../services/prayerService';
import { storage } from '../services/storage';
import {
  AdhanMode,
  AppScreen,
  PrayerKey,
  PrayerTimesData,
  SeasonalOccasion,
  UserSettings,
} from '../types/app';
import { PageHeader, ResilientImage } from './CommonUI';

// Hub for the Worship Bottom Tab
export function WorshipHubView({
  prayerData,
  now,
  occasions,
  onNavigate,
}: {
  prayerData: PrayerTimesData | null;
  now: Date;
  occasions: SeasonalOccasion[];
  onNavigate: (s: AppScreen) => void;
}) {
  const next = prayerData ? getNextPrayerInfo(prayerData.timings, now) : null;

  const cards: Array<{ id: AppScreen; title: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'prayers', title: 'مواقيت الصلاة والأذان', desc: 'الصلوات الخمس، التوقيت الصيفي، وصوت الأذان لكل صلاة', icon: Clock },
    { id: 'qibla', title: 'اتجاه القبلة والبوصلة', desc: 'بوصلة دقيقة بالدرجة نحو الكعبة المشرفة', icon: Compass },
    { id: 'learn-prayer', title: 'تعلم الصلاة والعبادات', desc: 'الصلوات الخمس، الوضوء، الغسل، الجمعة، العيد، الاستخارة، الجنازة', icon: BookOpen },
    { id: 'azkar', title: 'الأذكار والأدعية والسبحة', desc: 'أذكار الصباح والمساء، أدعية القرآن والسنة، والسبحة الإلكترونية', icon: HeartHandshake },
    { id: 'repeat', title: 'التكرار وتذكير الذكر', desc: 'اكتب ذكرك وحدد المدة ليصلك إشعار صوتي تلقائي في موعده', icon: Repeat },
  ];

  return (
    <div className="space-y-5 pb-8">
      <PageHeader title="العبادة" subtitle="الصلاة، القبلة، الأذكار، وتعلم العبادات" />

      <div
        role="button"
        tabIndex={0}
        onClick={() => onNavigate('prayers')}
        onKeyDown={(e) => e.key === 'Enter' && onNavigate('prayers')}
        className="relative overflow-hidden rounded-2xl cursor-pointer border border-[#C5A059]/30"
      >
        <ResilientImage src={APP_ASSETS.prayerBanner} alt="ساحة مسجد وقت الفجر" className="absolute inset-0 w-full h-full object-cover" />
        <div className="relative bg-gradient-to-l from-[#04281E]/92 to-[#04281E]/60 p-6 text-white flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-[#DFC389]">الصلاة القادمة · {prayerData?.cityName || 'القاهرة'}</p>
            <p className="text-2xl font-display font-bold mt-1">
              {next ? `${next.name} — ${formatTimeArabic12h(next.time)}` : 'جارٍ التحميل...'}
            </p>
          </div>
          <p className="text-2xl font-semibold tabular-nums text-[#DFC389]" dir="ltr">
            {next?.remainingText || '--:--:--'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onNavigate(c.id)}
              className="p-5 rounded-2xl bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 text-right flex items-start gap-4 hover:border-[#064E3B]/35 transition-colors cursor-pointer"
            >
              <span className="w-11 h-11 rounded-xl bg-[#064E3B]/10 dark:bg-[#C5A059]/15 text-[#064E3B] dark:text-[#DFC389] flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-display font-bold">{c.title}</h2>
                <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] mt-1 leading-6">{c.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {occasions.length > 0 && (
        <button
          type="button"
          onClick={() => onNavigate('seasonal')}
          className="w-full p-5 rounded-2xl bg-[#F6F0E1] dark:bg-[#172A22] border border-[#C5A059]/40 text-right flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <CalendarHeart className="w-6 h-6 text-[#8A6721] dark:text-[#DFC389]" />
            <div>
              <p className="text-sm font-bold">{occasions[0].title}</p>
              <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                {occasions[0].isActiveNow ? 'مناسبة جارية الآن' : `متبقٍ ${occasions[0].daysUntil} أيام`}
              </p>
            </div>
          </div>
          <span className="text-xs font-medium text-[#064E3B] dark:text-[#DFC389]">عرض</span>
        </button>
      )}
    </div>
  );
}

// Detailed Prayer Times & Adhan Control Screen
export function PrayerTimesView({
  prayerData,
  settings,
  now,
  onUpdateSettings,
  onOpenSettings,
  onPreviewAdhan,
  onBack,
}: {
  prayerData: PrayerTimesData | null;
  settings: UserSettings;
  now: Date;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onOpenSettings: () => void;
  onPreviewAdhan?: () => void;
  onBack: () => void;
}) {
  const next = prayerData ? getNextPrayerInfo(prayerData.timings, now) : null;
  const allKeys: PrayerKey[] = ['Fajr', 'Sunrise', 'Dhuhr', 'Asr', 'Maghrib', 'Isha'];

  const cycleMode = (p: Exclude<PrayerKey, 'Sunrise'>) => {
    const order: AdhanMode[] = ['full', 'short', 'silent'];
    const current = settings.prayerModes[p];
    const nextMode = order[(order.indexOf(current) + 1) % order.length];
    onUpdateSettings({
      prayerModes: { ...settings.prayerModes, [p]: nextMode },
    });
  };

  const modeLabel: Record<AdhanMode, string> = {
    full: 'أذان كامل',
    short: 'تنبيه قصير',
    silent: 'صامت',
  };

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="مواقيت الصلاة"
        subtitle={
          prayerData
            ? `${prayerData.cityName} · ${prayerData.hijriLabel} · ${prayerData.source === 'api' ? 'مصدر رسمي (الهيئة المصرية للمساحة)' : 'حساب فلكي محلي دون إنترنت'}`
            : 'جارٍ حساب المواقيت...'
        }
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-3 py-2 rounded-xl border border-[#064E3B]/20 dark:border-white/20 text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5" />
            <span>تغيير المدينة</span>
          </button>
        }
      />

      {prayerData && (
        <div className="rounded-2xl bg-white dark:bg-[#0F231C] border border-[#064E3B]/12 dark:border-white/12 divide-y divide-[#064E3B]/8 dark:divide-white/8">
          {allKeys.map((key) => {
            const isNext = next?.key === key;
            const isObligatory = key !== 'Sunrise';
            const mode = isObligatory ? settings.prayerModes[key] : null;
            return (
              <div
                key={key}
                className={`px-5 py-4 flex items-center justify-between gap-3 ${
                  isNext ? 'bg-[#064E3B]/8 dark:bg-[#C5A059]/12' : ''
                }`}
              >
                <div>
                  <p className={`text-base font-bold ${isNext ? 'text-[#064E3B] dark:text-[#DFC389]' : ''}`}>
                    {PRAYER_LABELS[key]}
                    {isNext && (
                      <span className="text-xs font-normal mr-2 text-[#8A6721] dark:text-[#DFC389]">
                        (الصلاة القادمة · {next?.remainingText})
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-base font-semibold tabular-nums">
                    {formatTimeArabic12h(prayerData.timings[key])}
                  </span>
                  {isObligatory && mode && (
                    <button
                      type="button"
                      onClick={() => cycleMode(key)}
                      className="min-w-[88px] px-2.5 py-1.5 rounded-lg border border-[#064E3B]/20 dark:border-white/20 text-xs flex items-center justify-center gap-1 cursor-pointer hover:bg-black/5"
                    >
                      {mode === 'silent' ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
                      <span>{modeLabel[mode]}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* DST & Adhan Voice Settings */}
      <div className="rounded-2xl p-5 bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">تعديل التوقيت الصيفي (+ ساعة يدويًا عند الحاجة)</p>
            <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
              فعّله إذا كان التوقيت الصيفي مُطبقًا في مدينتك ولم يُعكس تلقائيًا.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ daylightSavingAdjust: !settings.daylightSavingAdjust })}
            className={`px-4 py-2 rounded-xl text-xs font-medium cursor-pointer ${
              settings.daylightSavingAdjust
                ? 'bg-[#064E3B] text-white'
                : 'border border-[#064E3B]/20 dark:border-white/20'
            }`}
          >
            {settings.daylightSavingAdjust ? 'مفعّل' : 'إيقاف'}
          </button>
        </div>

        <div className="pt-3 border-t border-[#064E3B]/10 dark:border-white/10 space-y-2">
          <p className="text-sm font-semibold flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[#064E3B] dark:text-[#C5A059]" />
            <span>اختيار طابع صوت الأذان</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['egypt', 'أذان القاهرة (مصري)'],
                ['makkah', 'أذان مكة المكرمة'],
                ['madinah', 'أذان المدينة المنورة'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => onUpdateSettings({ adhanVoice: k })}
                className={`px-3.5 py-2 rounded-xl text-xs border cursor-pointer ${
                  settings.adhanVoice === k
                    ? 'bg-[#064E3B] text-white border-[#064E3B]'
                    : 'border-[#064E3B]/20 dark:border-white/20'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {onPreviewAdhan && (
            <button
              type="button"
              onClick={onPreviewAdhan}
              className="mt-2 w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-gradient-to-l from-[#064E3B] to-[#0A5A44] border border-[#C5A059]/60 text-[#F5DE9E] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer hover:brightness-110 transition-all shadow-sm"
            >
              <Bell className="w-4 h-4" />
              <span>معاينة شاشة الأذان الكاملة الآن (الله أكبر)</span>
            </button>
          )}
          <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7] leading-5">
            ملاحظة أمانة تقنية: قد تمنع بعض أنظمة الهواتف أو أوضاع توفير الطاقة تشغيل شاشة الأذان الكاملة في الخلفية؛ يُنصح بالسماح بالإشعارات واستثناء التطبيق من توفير البطارية في نسخة أندرويد.
          </p>
        </div>
      </div>
    </div>
  );
}

// Qibla Compass View
export function QiblaView({
  settings,
  onBack,
}: {
  settings: UserSettings;
  onBack: () => void;
}) {
  const city = getCityById(settings.cityId);
  const lat = settings.useGps && settings.gpsCoords ? settings.gpsCoords.lat : city.lat;
  const lng = settings.useGps && settings.gpsCoords ? settings.gpsCoords.lng : city.lng;
  const bearing = Math.round(calculateQiblaBearing(lat, lng));
  const distanceKm = getDistanceToKaabaKm(lat, lng);

  const [heading, setHeading] = useState<number | null>(null);
  const [sensorHint, setSensorHint] = useState('يمكنك استخدام الزاوية مباشرة أو تفعيل بوصلة الجهاز للمعايرة الحية.');

  useEffect(() => {
    const onOrientation = (e: DeviceOrientationEvent) => {
      const ev = e as DeviceOrientationEvent & { webkitCompassHeading?: number };
      if (typeof ev.webkitCompassHeading === 'number') {
        setHeading(Math.round(ev.webkitCompassHeading));
        setSensorHint('البوصلة نشطة وتستجيب لحركة الجهاز.');
      } else if (typeof e.alpha === 'number') {
        setHeading(Math.round((360 - e.alpha) % 360));
        setSensorHint('البوصلة نشطة — حرّك الهاتف على شكل رقم 8 عند الحاجة للمعايرة.');
      }
    };
    window.addEventListener('deviceorientation', onOrientation);
    return () => window.removeEventListener('deviceorientation', onOrientation);
  }, []);

  const needleDeg = heading !== null ? (bearing - heading + 360) % 360 : bearing;

  const cardinalLabel =
    bearing >= 45 && bearing < 135
      ? 'الشرق'
      : bearing >= 135 && bearing < 225
      ? 'الجنوب'
      : bearing >= 225 && bearing < 315
      ? 'الغرب'
      : 'الشمال';

  return (
    <div className="space-y-6 pb-10 max-w-xl mx-auto">
      <PageHeader
        title="اتجاه القبلة"
        subtitle={`${settings.useGps ? 'موقعك الحالي (GPS)' : `${city.city}، ${city.country}`} · ${distanceKm} كم إلى الكعبة المشرفة`}
        onBack={onBack}
      />

      <div className="rounded-2xl p-6 sm:p-8 bg-white dark:bg-[#0F231C] border border-[#064E3B]/12 dark:border-white/12 text-center space-y-6">
        <div className="relative mx-auto w-64 h-64 rounded-full overflow-hidden border-2 border-[#C5A059]/60 shadow-sm">
          <ResilientImage
            src={APP_ASSETS.qiblaCompass}
            alt="بوصلة القبلة"
            className="w-full h-full object-cover opacity-35"
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="absolute top-3 text-xs font-bold text-[#064E3B] dark:text-[#DFC389]">ش</div>
            <div className="absolute bottom-3 text-xs font-bold opacity-60">ج</div>
            <div className="absolute right-3 text-xs font-bold opacity-60">شرق</div>
            <div className="absolute left-3 text-xs font-bold opacity-60">غرب</div>

            {/* Rotating Qibla Pointer */}
            <div
              className="w-full h-full flex items-center justify-center transition-transform duration-300"
              style={{ transform: `rotate(${needleDeg}deg)` }}
            >
              <div className="relative flex flex-col items-center -mt-20">
                <div className="w-0 h-0 border-l-[12px] border-r-[12px] border-b-[28px] border-l-transparent border-r-transparent border-b-[#C5A059]" />
                <div className="w-1.5 h-20 bg-[#064E3B] dark:bg-[#DFC389] rounded-full" />
              </div>
            </div>
            <div className="absolute w-4 h-4 rounded-full bg-[#C5A059] border-2 border-white dark:border-[#0F231C]" />
          </div>
        </div>

        <div>
          <p className="text-4xl font-bold tabular-nums text-[#064E3B] dark:text-[#DFC389]">
            {bearing}°
          </p>
          <p className="text-sm text-[#4A5E56] dark:text-[#A3B6AE] mt-1">
            اتجاه القبلة باتجاه {cardinalLabel} من الشمال الحقيقي
          </p>
          {heading !== null && (
            <p className="text-xs text-[#8A6721] dark:text-[#DFC389] mt-1 tabular-nums">
              زاوية الجهاز الحالية: {heading}°
            </p>
          )}
        </div>

        <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] leading-6">
          {sensorHint}
          <br />
          إذا كانت دقة المستشعر ضعيفة، ابتعد عن الأجهزة المعدنية وحرّك الهاتف على شكل رقم 8 في الهواء.
        </p>
      </div>
    </div>
  );
}

// Learn Prayer & Worship View
export function LearnPrayerView({
  prayerData,
  now,
  onBack,
}: {
  prayerData: PrayerTimesData | null;
  now: Date;
  onBack: () => void;
}) {
  const [selected, setSelected] = useState<WorshipGuide | null>(null);
  const next = prayerData ? getNextPrayerInfo(prayerData.timings, now) : null;

  if (selected) {
    return (
      <div className="space-y-5 pb-10 max-w-3xl mx-auto">
        <PageHeader
          title={selected.title}
          subtitle={selected.rakahs || 'أحكام وطريقة الأداء العملية'}
          onBack={() => setSelected(null)}
        />

        <div className="rounded-2xl p-5 sm:p-6 bg-white dark:bg-[#0F231C] border border-[#064E3B]/12 dark:border-white/12 space-y-5 text-sm leading-7">
          <div>
            <h3 className="font-bold text-[#064E3B] dark:text-[#DFC389]">ما هي؟</h3>
            <p>{selected.whatIsIt}</p>
          </div>
          <div>
            <h3 className="font-bold text-[#064E3B] dark:text-[#DFC389]">لماذا نؤديها؟</h3>
            <p>{selected.why}</p>
          </div>
          <div>
            <h3 className="font-bold text-[#064E3B] dark:text-[#DFC389]">متى وقتها؟</h3>
            <p>{selected.when}</p>
          </div>
          <div>
            <h3 className="font-bold text-[#064E3B] dark:text-[#DFC389] mb-2">
              كيفية الأداء خطوة بخطوة (وماذا نقول)
            </h3>
            <div className="space-y-2.5">
              {selected.steps.map((st, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-[#F7F6F2] dark:bg-[#0B1B15] border border-[#064E3B]/10 dark:border-white/10"
                >
                  <p className="font-semibold">{st.step}</p>
                  <p className="text-xs sm:text-sm text-[#4A5E56] dark:text-[#BACBC4] mt-0.5">{st.say}</p>
                </div>
              ))}
            </div>
          </div>
          <div>
            <h3 className="font-bold text-[#064E3B] dark:text-[#DFC389]">الأذكار والأدعية</h3>
            <p>{selected.azkar}</p>
          </div>
          <div>
            <h3 className="font-bold text-amber-800 dark:text-amber-300">الأخطاء الشائعة</h3>
            <ul className="list-disc list-inside space-y-1">
              {selected.commonMistakes.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-bold text-[#064E3B] dark:text-[#DFC389]">الأدلة من القرآن والسنة</h3>
            <ul className="list-disc list-inside space-y-1">
              {selected.evidences.map((ev, i) => (
                <li key={i}>{ev}</li>
              ))}
            </ul>
          </div>
          <div className="p-4 rounded-xl bg-[#F6F0E1] dark:bg-[#172A22] border border-[#C5A059]/35">
            <h3 className="font-bold text-[#8A6721] dark:text-[#DFC389] mb-1">
              توضيح المسائل الخلافية المعتبرة
            </h3>
            <p className="text-xs sm:text-sm">{selected.differencesNote}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="تعلم الصلاة والعبادات"
        subtitle={next ? `الصلاة القادمة: ${next.name} (${formatTimeArabic12h(next.time)})` : 'دليل عملي موثق خطوة بخطوة'}
        onBack={onBack}
      />

      {(['obligatory', 'purification', 'special'] as const).map((cat) => {
        const heading =
          cat === 'obligatory'
            ? 'الصلوات الخمس المفروضة'
            : cat === 'purification'
            ? 'الطهارة والوضوء والغسل'
            : 'الصلوات الخاصة والنوافل';
        const items = WORSHIP_GUIDES.filter((g) => g.category === cat);
        return (
          <section key={cat} className="space-y-3">
            <h2 className="text-lg font-display font-bold text-[#064E3B] dark:text-[#DFC389]">
              {heading}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {items.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelected(g)}
                  className="p-4 rounded-xl bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 text-right hover:border-[#064E3B]/40 cursor-pointer space-y-1"
                >
                  <p className="text-base font-bold">{g.title}</p>
                  {g.rakahs && (
                    <p className="text-xs text-[#8A6721] dark:text-[#DFC389]">{g.rakahs}</p>
                  )}
                  <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] line-clamp-2 leading-5">
                    {g.whatIsIt}
                  </p>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

// Seasonal Islamic Occasions View (auto-shown only within 10 days of real occasion)
export function SeasonalOccasionsView({
  occasions,
  prayerData,
  onBack,
  onOpenKhatma,
}: {
  occasions: SeasonalOccasion[];
  prayerData: PrayerTimesData | null;
  onBack: () => void;
  onOpenKhatma: () => void;
}) {
  const [fastingLog, setFastingLog] = useState<Record<string, boolean>>(() =>
    storage.getFastingLog()
  );

  const toggleFast = (dayNum: number) => {
    const key = `ramadan-${dayNum}`;
    const next = { ...fastingLog, [key]: !fastingLog[key] };
    setFastingLog(next);
    storage.saveFastingLog(next);
  };

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="المواسم والمناسبات الإسلامية"
        subtitle={prayerData ? prayerData.hijriLabel : 'يظهر تلقائيًا قبل كل مناسبة بعشرة أيام'}
        onBack={onBack}
      />

      {occasions.length === 0 ? (
        <div className="rounded-2xl p-8 bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 text-center space-y-2">
          <p className="text-base font-semibold">لا توجد مناسبة إسلامية خلال الأيام العشرة القادمة.</p>
          <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
            يظهر هذا القسم تلقائيًا قبل رمضان وعيد الفطر والحج وعرفة وعيد الأضحى وعاشوراء بعشرة أيام ويختفي بعد انتهاء المناسبة.
          </p>
        </div>
      ) : (
        occasions.map((occ) => (
          <div
            key={occ.id}
            className="rounded-2xl p-5 sm:p-6 bg-white dark:bg-[#0F231C] border border-[#C5A059]/40 space-y-4"
          >
            <div>
              <p className="text-xs text-[#8A6721] dark:text-[#DFC389]">
                {occ.isActiveNow ? 'المناسبة جارية الآن' : `متبقٍ ${occ.daysUntil} أيام`}
              </p>
              <h2 className="text-2xl font-display font-bold mt-1">{occ.title}</h2>
              <p className="text-sm text-[#4A5E56] dark:text-[#BACBC4] mt-1 leading-7">
                {occ.description}
              </p>
            </div>

            {occ.id === 'ramadan' && prayerData && (
              <div className="p-4 rounded-xl bg-[#F6F0E1] dark:bg-[#172A22] space-y-3">
                <div className="flex flex-wrap justify-between gap-2 text-sm">
                  <span>الإمساك / الفجر: <strong className="tabular-nums">{formatTimeArabic12h(prayerData.timings.Fajr)}</strong></span>
                  <span>الإفطار / المغرب: <strong className="tabular-nums">{formatTimeArabic12h(prayerData.timings.Maghrib)}</strong></span>
                </div>
                <p className="text-xs font-medium">متابعة صيام أيام رمضان (اضغط لتحديد اليوم):</p>
                <div className="grid grid-cols-6 sm:grid-cols-10 gap-1.5">
                  {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => {
                    const checked = Boolean(fastingLog[`ramadan-${d}`]);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleFast(d)}
                        className={`h-9 rounded-lg text-xs font-semibold tabular-nums flex items-center justify-center gap-0.5 cursor-pointer border ${
                          checked
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-white dark:bg-[#0F231C] border-[#064E3B]/20'
                        }`}
                      >
                        {checked ? <CheckCircle2 className="w-3.5 h-3.5" /> : d}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={onOpenKhatma}
                  className="text-xs font-medium text-[#064E3B] dark:text-[#DFC389] underline cursor-pointer"
                >
                  افتح متابعة ختمة رمضان
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {occ.highlights.map((h, i) => (
                <div key={i} className="p-3.5 rounded-xl bg-[#F7F6F2] dark:bg-[#0B1B15]">
                  <h3 className="text-sm font-bold">{h.title}</h3>
                  <p className="text-xs text-[#4A5E56] dark:text-[#A3B6AE] mt-1 leading-6">{h.detail}</p>
                </div>
              ))}
            </div>

            {occ.duas.map((d, i) => (
              <div key={i} className="p-4 rounded-xl border border-[#C5A059]/30 space-y-1">
                <p className="font-display text-base leading-8">{d.text}</p>
                <p className="text-xs text-[#8A6721] dark:text-[#DFC389]">{d.source}</p>
              </div>
            ))}
          </div>
        ))
      )}
    </div>
  );
}
