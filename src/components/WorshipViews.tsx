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
import {
  ADHAN_BACKGROUNDS,
  ADHAN_VOICES,
  AdhanBackgroundId,
  AdhanVoiceId,
} from '../data/adhanConfig';
import { getOfflineAudioObjectUrl } from '../services/storage';
import { PageHeader, ResilientImage } from './CommonUI';

// Hub for the Worship Bottom Tab
export function WorshipHubView({
  prayerData,
  now,
  occasions,
  onNavigate,
  onExit,
}: {
  prayerData: PrayerTimesData | null;
  now: Date;
  occasions: SeasonalOccasion[];
  onNavigate: (s: AppScreen) => void;
  onExit?: () => void;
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
      <PageHeader title="العبادة" subtitle="الصلاة، القبلة، الأذكار، وتعلم العبادات" onExit={onExit} />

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

  const [previewingVoiceId, setPreviewingVoiceId] = useState<AdhanVoiceId | null>(null);
  const previewAudioRef = React.useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      previewAudioRef.current?.pause();
    };
  }, []);

  const setPrayerEnabled = (p: Exclude<PrayerKey, 'Sunrise'>, enabled: boolean) => {
    onUpdateSettings({
      prayerModes: { ...settings.prayerModes, [p]: enabled ? 'full' : 'silent' },
    });
  };

  const togglePreviewVoice = async (voiceId: AdhanVoiceId, url: string) => {
    const el = previewAudioRef.current;
    if (!el) return;
    if (previewingVoiceId === voiceId) {
      el.pause();
      setPreviewingVoiceId(null);
      return;
    }
    try {
      const cached = await getOfflineAudioObjectUrl(url);
      el.src = cached || url;
      el.currentTime = 0;
      await el.play();
      setPreviewingVoiceId(voiceId);
    } catch {
      setPreviewingVoiceId(null);
    }
  };

  const activeBgId: AdhanBackgroundId = settings.adhanBackgroundId || 'kaaba';

  return (
    <div className="space-y-5 pb-10">
      <audio
        ref={previewAudioRef}
        onEnded={() => setPreviewingVoiceId(null)}
        onPause={() => setPreviewingVoiceId(null)}
      />

      <PageHeader
        title="مواقيت الصلاة والأذان"
        subtitle={
          prayerData
            ? `${prayerData.cityName} · ${prayerData.hijriLabel} · ${prayerData.source === 'api' ? 'مصدر رسمي' : 'حساب محلي دون إنترنت'}`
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
            <span>المدينة</span>
          </button>
        }
      />

      {/* Per-prayer Clear On/Off Adhan Control */}
      {prayerData && (
        <div className="rounded-2xl bg-white dark:bg-[#0F231C] border border-[#064E3B]/12 dark:border-white/12 divide-y divide-[#064E3B]/8 dark:divide-white/8 overflow-hidden">
          {allKeys.map((key) => {
            const isNext = next?.key === key;
            const isObligatory = key !== 'Sunrise';
            const enabled = isObligatory ? settings.prayerModes[key] !== 'silent' : false;
            return (
              <div
                key={key}
                className={`px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2.5 ${
                  isNext ? 'bg-[#064E3B]/8 dark:bg-[#C5A059]/12' : ''
                }`}
              >
                <div>
                  <p className={`text-base font-bold ${isNext ? 'text-[#064E3B] dark:text-[#DFC389]' : ''}`}>
                    {PRAYER_LABELS[key]}
                    {isNext && (
                      <span className="text-xs font-normal mr-2 text-[#8A6721] dark:text-[#DFC389]">
                        (القادمة · {next?.remainingText})
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="text-base font-semibold tabular-nums">
                    {formatTimeArabic12h(prayerData.timings[key])}
                  </span>
                  {isObligatory && (
                    <div className="inline-flex rounded-xl border border-[#064E3B]/15 dark:border-white/15 overflow-hidden text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setPrayerEnabled(key, true)}
                        className={`px-3 py-1.5 flex items-center gap-1 cursor-pointer transition-colors ${
                          enabled
                            ? 'bg-[#064E3B] text-[#F0D58B]'
                            : 'bg-transparent text-[#5B6F67] dark:text-[#9CB0A7]'
                        }`}
                      >
                        <Bell className="w-3.5 h-3.5" />
                        <span>يؤذّن</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrayerEnabled(key, false)}
                        className={`px-3 py-1.5 flex items-center gap-1 cursor-pointer transition-colors ${
                          !enabled
                            ? 'bg-red-600 text-white'
                            : 'bg-transparent text-[#5B6F67] dark:text-[#9CB0A7]'
                        }`}
                      >
                        <BellOff className="w-3.5 h-3.5" />
                        <span>لا يؤذّن</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Real Human Muezzin Voice Picker with Live Audio Preview */}
      <div className="rounded-2xl p-5 bg-white dark:bg-[#0F231C] border border-[#064E3B]/12 dark:border-white/12 space-y-4">
        <div className="space-y-1">
          <p className="text-base font-display font-bold flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-[#064E3B] dark:text-[#F0D58B]" />
            <span>اختيار صوت المؤذن الفعلي</span>
          </p>
          <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
            تسجيلات حقيقية خاشعة محفوظة داخل التطبيق وتعمل فورًا دون إنترنت. اضغط «استماع» لتجربة الصوت.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ADHAN_VOICES.map((voice) => {
            const selected = settings.adhanVoice === voice.id;
            const isPlayingThis = previewingVoiceId === voice.id;
            return (
              <div
                key={voice.id}
                onClick={() => onUpdateSettings({ adhanVoice: voice.id })}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && onUpdateSettings({ adhanVoice: voice.id })}
                className={`p-3.5 rounded-2xl border-2 flex items-center justify-between gap-3 cursor-pointer transition-all ${
                  selected
                    ? 'border-[#C5A059] bg-[#FBF6E8] dark:bg-[#172C23]'
                    : 'border-[#064E3B]/12 dark:border-white/12 hover:border-[#C5A059]/60'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="text-sm font-bold truncate flex items-center gap-1.5">
                    {selected && <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-[#F0D58B] shrink-0" />}
                    <span>{voice.name}</span>
                  </p>
                  <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] truncate">
                    {voice.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePreviewVoice(voice.id, voice.url);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                    isPlayingThis
                      ? 'bg-red-600 text-white'
                      : 'bg-[#064E3B] text-[#F0D58B]'
                  }`}
                >
                  {isPlayingThis ? 'إيقاف' : 'استماع'}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sacred & Nature Background Photo Picker for Adhan Screen */}
      <div className="rounded-2xl p-5 bg-white dark:bg-[#0F231C] border border-[#064E3B]/12 dark:border-white/12 space-y-4">
        <div className="space-y-1">
          <p className="text-base font-display font-bold">
            اختيار صورة خلفية شاشة الأذان
          </p>
          <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
            تظهر هذه الصورة كاملةً مع صوت المؤذن عند حلول وقت الصلاة.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {ADHAN_BACKGROUNDS.map((bg) => {
            const selected = activeBgId === bg.id;
            return (
              <button
                key={bg.id}
                type="button"
                onClick={() => onUpdateSettings({ adhanBackgroundId: bg.id })}
                className={`group relative rounded-2xl overflow-hidden aspect-[3/4] border-3 text-right cursor-pointer transition-all ${
                  selected
                    ? 'border-[#C5A059] ring-2 ring-[#C5A059]/45 scale-[1.02]'
                    : 'border-transparent hover:border-[#C5A059]/50'
                }`}
              >
                <img
                  src={bg.url}
                  alt={bg.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent flex flex-col justify-end p-2.5 text-white">
                  <p className="text-xs font-bold leading-snug">{bg.name}</p>
                  <p className="text-[10px] text-white/80 leading-tight">{bg.subtitle}</p>
                </div>
                {selected && (
                  <span className="absolute top-2 left-2 w-6 h-6 rounded-full bg-[#F0D58B] text-[#05231B] flex items-center justify-center shadow">
                    <CheckCircle2 className="w-4 h-4" />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {onPreviewAdhan && (
          <button
            type="button"
            onClick={() => {
              previewAudioRef.current?.pause();
              setPreviewingVoiceId(null);
              onPreviewAdhan();
            }}
            className="w-full min-h-[48px] px-5 rounded-xl bg-gradient-to-l from-[#064E3B] to-[#0A5A44] border border-[#C5A059]/60 text-[#F5DE9E] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer hover:brightness-110 transition-all shadow-sm"
          >
            <Bell className="w-4 h-4" />
            <span>معاينة شاشة الأذان الآن بالصوت والصورة</span>
          </button>
        )}
      </div>

      {/* DST Toggle + Honest Android Note */}
      <div className="rounded-2xl p-5 bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 space-y-3">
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
            className={`px-4 py-2 rounded-xl text-xs font-medium cursor-pointer shrink-0 ${
              settings.daylightSavingAdjust
                ? 'bg-[#064E3B] text-white'
                : 'border border-[#064E3B]/20 dark:border-white/20'
            }`}
          >
            {settings.daylightSavingAdjust ? 'مفعّل' : 'إيقاف'}
          </button>
        </div>

        <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7] leading-5 pt-2 border-t border-[#064E3B]/10 dark:border-white/10">
          يعمل الأذان بصوت المؤذن الفعلي تلقائيًا حتى لو كنت في تطبيق آخر أو كان التطبيق مغلقًا داخل نسخة أندرويد (APK) بعد منح إذن الإشعارات والمنبهات الدقيقة واستثناء التطبيق من توفير البطارية. في متصفحات الويب المغلقة بالكامل يمنع المتصفح إطلاق الصوت تلقائيًا.
        </p>
      </div>
    </div>
  );
}

// Qibla Compass View with tilt-compensated heading, upright-tilt lock & calibration guide
function computeTiltCompensatedHeading(alpha: number, beta: number, gamma: number): number {
  const degToRad = Math.PI / 180;
  const _x = beta * degToRad;
  const _y = gamma * degToRad;
  const _z = alpha * degToRad;

  const cX = Math.cos(_x);
  const cY = Math.cos(_y);
  const cZ = Math.cos(_z);
  const sX = Math.sin(_x);
  const sY = Math.sin(_y);
  const sZ = Math.sin(_z);

  // Project device Y-axis (top edge) onto horizontal Earth plane (W3C standard)
  const Vx = -cZ * sY - sZ * sX * cY;
  const Vy = -sZ * sY + cZ * sX * cY;
  let heading = Math.atan2(Vx, Vy) * (180 / Math.PI);
  heading = (heading + 360) % 360;
  return heading;
}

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
  const [isTilted, setIsTilted] = useState(false);
  const [usingAbsolute, setUsingAbsolute] = useState(false);
  const [sensorHint, setSensorHint] = useState('ضع الهاتف أفقيًا تمامًا لقراءة دقيقة للقبلة.');
  const smoothVecRef = React.useRef<{ x: number; y: number } | null>(null);
  const gotAbsoluteRef = React.useRef(false);

  useEffect(() => {
    const processReading = (rawHeading: number, beta: number | null, gamma: number | null, isAbs: boolean) => {
      if (isAbs) gotAbsoluteRef.current = true;
      // Lock reading when phone is tilted upright so raising/lowering phone NEVER jumps Qibla
      const tilted =
        (typeof beta === 'number' && (Math.abs(beta) > 55)) ||
        (typeof gamma === 'number' && (Math.abs(gamma) > 40));
      setIsTilted(tilted);
      if (tilted) {
        setSensorHint('الهاتف مائل حاليًا — تم تثبيت المؤشر مؤقتًا. ضعه أفقيًا على راحة يدك.');
        return;
      }

      const rad = (rawHeading * Math.PI) / 180;
      const nx = Math.cos(rad);
      const ny = Math.sin(rad);
      const alphaSmooth = 0.16; // gentle low-pass filter to eliminate jitter
      if (!smoothVecRef.current) {
        smoothVecRef.current = { x: nx, y: ny };
      } else {
        smoothVecRef.current = {
          x: smoothVecRef.current.x * (1 - alphaSmooth) + nx * alphaSmooth,
          y: smoothVecRef.current.y * (1 - alphaSmooth) + ny * alphaSmooth,
        };
      }
      const smoothed = (Math.atan2(smoothVecRef.current.y, smoothVecRef.current.x) * 180) / Math.PI;
      setHeading(Math.round((smoothed + 360) % 360));
      setUsingAbsolute(isAbs || gotAbsoluteRef.current);
      setSensorHint(
        isAbs
          ? 'البوصلة المغناطيسية المطلقة نشطة ومستقرة.'
          : 'البوصلة نشطة — ثبّت الهاتف أفقيًا وحرّكه على شكل 8 للمعايرة.'
      );
    };

    const onAbsoluteOrientation = (e: DeviceOrientationEvent) => {
      if (typeof e.alpha !== 'number') return;
      const beta = typeof e.beta === 'number' ? e.beta : 0;
      const gamma = typeof e.gamma === 'number' ? e.gamma : 0;
      const computed = computeTiltCompensatedHeading(e.alpha, beta, gamma);
      processReading(computed, beta, gamma, true);
    };

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (gotAbsoluteRef.current) return; // prefer absolute compass sensor over relative!
      const ev = e as DeviceOrientationEvent & { webkitCompassHeading?: number };
      const beta = typeof e.beta === 'number' ? e.beta : 0;
      const gamma = typeof e.gamma === 'number' ? e.gamma : 0;
      if (typeof ev.webkitCompassHeading === 'number') {
        processReading(ev.webkitCompassHeading, beta, gamma, true);
      } else if (typeof e.alpha === 'number') {
        const computed = computeTiltCompensatedHeading(e.alpha, beta, gamma);
        processReading(computed, beta, gamma, Boolean(e.absolute));
      }
    };

    window.addEventListener('deviceorientationabsolute' as any, onAbsoluteOrientation);
    window.addEventListener('deviceorientation', onOrientation);
    return () => {
      window.removeEventListener('deviceorientationabsolute' as any, onAbsoluteOrientation);
      window.removeEventListener('deviceorientation', onOrientation);
    };
  }, []);

  const needleDeg = heading !== null ? (bearing - heading + 360) % 360 : bearing;
  const alignedDelta = heading !== null ? Math.min(needleDeg, 360 - needleDeg) : 180;
  const isAligned = heading !== null && !isTilted && alignedDelta <= 10;

  const cardinalLabel =
    bearing >= 45 && bearing < 135
      ? 'الشرق'
      : bearing >= 135 && bearing < 225
      ? 'الجنوب'
      : bearing >= 225 && bearing < 315
      ? 'الغرب'
      : 'الشمال';

  return (
    <div className="space-y-5 pb-10 max-w-xl mx-auto">
      <PageHeader
        title="اتجاه القبلة"
        subtitle={`${settings.useGps ? 'موقعك الحالي (GPS)' : `${city.city}، ${city.country}`} · ${distanceKm} كم إلى الكعبة المشرفة`}
        onBack={onBack}
      />

      {isTilted && (
        <div className="rounded-2xl p-3.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-400/60 text-amber-900 dark:text-amber-200 text-xs font-bold text-center leading-6">
          ضع الهاتف مسطّحًا (أفقيًا) بدون رفعه لأعلى أو لأسفل — تم تثبيت السهم مؤقتًا لمنع تغيّر الاتجاه بالخطأ.
        </div>
      )}

      <div className={`rounded-2xl p-6 sm:p-8 bg-white dark:bg-[#0F231C] border-2 text-center space-y-5 transition-colors ${isAligned ? 'border-emerald-500 shadow-lg' : 'border-[#064E3B]/12 dark:border-white/12'}`}>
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
              className="w-full h-full flex items-center justify-center transition-transform duration-200 ease-out"
              style={{ transform: `rotate(${needleDeg}deg)` }}
            >
              <div className="relative flex flex-col items-center -mt-20">
                <div className={`w-0 h-0 border-l-[12px] border-r-[12px] border-b-[28px] border-l-transparent border-r-transparent ${isAligned ? 'border-b-emerald-500' : 'border-b-[#C5A059]'}`} />
                <div className={`w-1.5 h-20 rounded-full ${isAligned ? 'bg-emerald-500' : 'bg-[#064E3B] dark:bg-[#DFC389]'}`} />
              </div>
            </div>
            <div className={`absolute w-4 h-4 rounded-full border-2 border-white dark:border-[#0F231C] ${isAligned ? 'bg-emerald-500' : 'bg-[#C5A059]'}`} />
          </div>
        </div>

        <div>
          {isAligned && (
            <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 mb-1">
              أنت الآن باتجاه الكعبة المشرفة مباشرةً
            </p>
          )}
          <p className="text-4xl font-bold tabular-nums text-[#064E3B] dark:text-[#DFC389]">
            {bearing}°
          </p>
          <p className="text-sm text-[#4A5E56] dark:text-[#A3B6AE] mt-1">
            اتجاه القبلة نحو {cardinalLabel} من الشمال الحقيقي
          </p>
          {heading !== null && (
            <p className="text-xs text-[#8A6721] dark:text-[#DFC389] mt-1 tabular-nums">
              زاوية الهاتف: {heading}° · {usingAbsolute ? 'مستشعر مطلق دقيق' : 'تقديري'}
            </p>
          )}
          <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] mt-2 leading-6">
            {sensorHint}
          </p>
        </div>
      </div>

      {/* Clear Qibla Accuracy & Phone Settings Checklist */}
      <div className="rounded-2xl p-5 bg-[#F6F0E1] dark:bg-[#142720] border border-[#C5A059]/40 space-y-2.5 text-xs leading-6 text-[#2B4038] dark:text-[#CEDAD5]">
        <h3 className="text-sm font-display font-bold text-[#064E3B] dark:text-[#F5DE9E]">
          إعدادات وضبط القبلة بأعلى دقة ممكنة:
        </h3>
        <ul className="list-disc list-inside space-y-1.5">
          <li><strong>ضع الهاتف مسطّحًا:</strong> على سطح مستوٍ أو راحة يدك ولا تميله لأعلى/لأسفل أثناء القياس.</li>
          <li><strong>تفعيل دقة الموقع العالية:</strong> من إعدادات الهاتف ← الموقع الجغرافي ← فعّل «دقة الموقع العالية (GPS)» ثم حدّث مدينتك.</li>
          <li><strong>معايرة البوصلة:</strong> حرّك الهاتف في الهواء على شكل رقم <strong>8</strong> مرتين لإعادة ضبط الحساس المغناطيسي.</li>
          <li><strong>الابتعاد عن المعادن والمغناطيس:</strong> انزع أي جراب مغناطيسي وابتعد عن أجهزة التلفاز والحديد والراوتر.</li>
        </ul>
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
