import { CityOption, PrayerKey, PrayerTimesData, SeasonalOccasion } from '../types/app';
import { storage } from './storage';

const HIJRI_MONTHS_AR = [
  'محرم',
  'صفر',
  'ربيع الأول',
  'ربيع الآخر',
  'جمادى الأولى',
  'جمادى الآخرة',
  'رجب',
  'شعبان',
  'رمضان',
  'شوال',
  'ذو القعدة',
  'ذو الحجة',
];

export const PRAYER_LABELS: Record<PrayerKey, string> = {
  Fajr: 'الفجر',
  Sunrise: 'الشروق',
  Dhuhr: 'الظهر',
  Asr: 'العصر',
  Maghrib: 'المغرب',
  Isha: 'العشاء',
};

export const OBLIGATORY_PRAYERS: Array<Exclude<PrayerKey, 'Sunrise'>> = [
  'Fajr',
  'Dhuhr',
  'Asr',
  'Maghrib',
  'Isha',
];

// Accurate Qibla bearing via great-circle spherical formula to Kaaba (21.4225°N, 39.8262°E)
export function calculateQiblaBearing(lat: number, lng: number): number {
  const kaabaLat = (21.422487 * Math.PI) / 180;
  const kaabaLng = (39.826206 * Math.PI) / 180;
  const userLat = (lat * Math.PI) / 180;
  const userLng = (lng * Math.PI) / 180;
  const dLng = kaabaLng - userLng;

  const y = Math.sin(dLng);
  const x = Math.cos(userLat) * Math.tan(kaabaLat) - Math.sin(userLat) * Math.cos(dLng);
  const deg = (Math.atan2(y, x) * 180) / Math.PI;
  return (deg + 360) % 360;
}

export function getDistanceToKaabaKm(lat: number, lng: number): number {
  const R = 6371;
  const dLat = ((21.422487 - lat) * Math.PI) / 180;
  const dLng = ((39.826206 - lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat * Math.PI) / 180) *
      Math.cos((21.422487 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

// Offline Hijri conversion via Intl islamic-umalqura (built into modern browsers & Android WebView)
export function getLocalHijriDate(date: Date = new Date()): {
  day: number;
  month: number;
  monthName: string;
  year: number;
  label: string;
} {
  try {
    const formatter = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    const parts = formatter.formatToParts(date);
    const day = Number(parts.find((p) => p.type === 'day')?.value || 1);
    const month = Number(parts.find((p) => p.type === 'month')?.value || 1);
    const year = Number(parts.find((p) => p.type === 'year')?.value || 1448);
    const monthName = HIJRI_MONTHS_AR[month - 1] || 'محرم';
    return {
      day,
      month,
      monthName,
      year,
      label: `${day} ${monthName} ${year} هـ`,
    };
  } catch {
    return {
      day: 1,
      month: 1,
      monthName: 'محرم',
      year: 1448,
      label: 'تقويم هجري',
    };
  }
}

export function getGregorianLabel(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toLocaleDateString('ar');
  }
}

// Pure astronomical offline prayer times calculation (Egyptian Authority angles: Fajr 19.5°, Isha 17.5°)
function toRad(d: number) {
  return (d * Math.PI) / 180;
}
function toDeg(r: number) {
  return (r * 180) / Math.PI;
}
function fixHour(h: number) {
  return ((h % 24) + 24) % 24;
}
function fmtHHMM(h: number): string {
  const fixed = fixHour(h);
  const hh = Math.floor(fixed);
  const mm = Math.round((fixed - hh) * 60);
  if (mm === 60) return `${String((hh + 1) % 24).padStart(2, '0')}:00`;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

export function calculateOfflinePrayerTimes(
  lat: number,
  lng: number,
  tzOffset: number,
  date: Date = new Date(),
  method = 5
): Record<PrayerKey, string> {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  const dayOfYear = Math.floor(diff / 86400000);

  const g = toRad((360 / 365.25) * (dayOfYear - 1));
  // Equation of time (hours) & solar declination (radians)
  const eqt =
    (229.18 *
      (0.000075 +
        0.001868 * Math.cos(g) -
        0.032077 * Math.sin(g) -
        0.014615 * Math.cos(2 * g) -
        0.040849 * Math.sin(2 * g))) /
    60;
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);

  const solarNoon = 12 + tzOffset - lng / 15 - eqt;

  const hourAngle = (angleDeg: number) => {
    const cosH =
      (Math.sin(toRad(angleDeg)) - Math.sin(toRad(lat)) * Math.sin(decl)) /
      (Math.cos(toRad(lat)) * Math.cos(decl));
    if (cosH > 1) return 0;
    if (cosH < -1) return 12;
    return toDeg(Math.acos(cosH)) / 15;
  };

  const fajrAngle = method === 4 ? -18.5 : method === 5 ? -19.5 : -18;
  const ishaAngle = method === 5 ? -17.5 : -18;
  const ishaOffset = method === 4 ? 1.5 : 0; // Umm Al-Qura adds 90 min

  // Shafi'i Asr (shadow factor 1)
  const asrAlt = toDeg(Math.atan(1 / (1 + Math.tan(Math.abs(toRad(lat) - decl)))));

  const fajr = solarNoon - hourAngle(fajrAngle);
  const sunrise = solarNoon - hourAngle(-0.833);
  const dhuhr = solarNoon + 0.03; // slight 2-min precaution
  const asr = solarNoon + hourAngle(asrAlt);
  const maghrib = solarNoon + hourAngle(-0.833);
  const isha = ishaOffset > 0 ? maghrib + ishaOffset : solarNoon + hourAngle(ishaAngle);

  return {
    Fajr: fmtHHMM(fajr),
    Sunrise: fmtHHMM(sunrise),
    Dhuhr: fmtHHMM(dhuhr),
    Asr: fmtHHMM(asr),
    Maghrib: fmtHHMM(maghrib),
    Isha: fmtHHMM(isha),
  };
}

function addMinutesToHHMM(hhmm: string, mins: number): string {
  const [hStr, mStr] = hhmm.split(':');
  const total = (Number(hStr) * 60 + Number(mStr) + mins + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export async function fetchPrayerTimes(
  city: CityOption,
  coords: { lat: number; lng: number } | null,
  dstAdjust: boolean
): Promise<PrayerTimesData> {
  const now = new Date();
  const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const lat = coords ? coords.lat : city.lat;
  const lng = coords ? coords.lng : city.lng;
  const cacheKey = `${coords ? `${lat.toFixed(2)}_${lng.toFixed(2)}` : city.id}_${dateKey}_${dstAdjust ? 1 : 0}`;

  const cached = storage.getCachedPrayer<PrayerTimesData>(cacheKey);
  if (cached) return cached;

  const localHijri = getLocalHijriDate(now);
  const gregorianLabel = getGregorianLabel(now);
  const tzOffset = Math.round(-now.getTimezoneOffset() / 60) || city.tzOffset;

  const applyDst = (t: Record<PrayerKey, string>): Record<PrayerKey, string> => {
    if (!dstAdjust) return t;
    return {
      Fajr: addMinutesToHHMM(t.Fajr, 60),
      Sunrise: addMinutesToHHMM(t.Sunrise, 60),
      Dhuhr: addMinutesToHHMM(t.Dhuhr, 60),
      Asr: addMinutesToHHMM(t.Asr, 60),
      Maghrib: addMinutesToHHMM(t.Maghrib, 60),
      Isha: addMinutesToHHMM(t.Isha, 60),
    };
  };

  if (navigator.onLine) {
    try {
      const apiUrl = coords
        ? `https://api.aladhan.com/v1/timings/${Math.floor(now.getTime() / 1000)}?latitude=${lat}&longitude=${lng}&method=${city.method}`
        : `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city.cityEn)}&country=${encodeURIComponent(city.countryEn)}&method=${city.method}`;

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(apiUrl, { signal: controller.signal });
      clearTimeout(timeout);

      if (res.ok) {
        const json = await res.json();
        const raw = json?.data?.timings;
        const hData = json?.data?.date?.hijri;
        if (raw) {
          const clean = (s: string) => String(s || '00:00').split(' ')[0].slice(0, 5);
          const timings = applyDst({
            Fajr: clean(raw.Fajr),
            Sunrise: clean(raw.Sunrise),
            Dhuhr: clean(raw.Dhuhr),
            Asr: clean(raw.Asr),
            Maghrib: clean(raw.Maghrib),
            Isha: clean(raw.Isha),
          });
          const hijriMonth = Number(hData?.month?.number || localHijri.month);
          const hijriDay = Number(hData?.day || localHijri.day);
          const hijriYear = Number(hData?.year || localHijri.year);
          const hijriMonthName = HIJRI_MONTHS_AR[hijriMonth - 1] || localHijri.monthName;
          const result: PrayerTimesData = {
            dateKey,
            gregorianLabel,
            hijriDay,
            hijriMonth,
            hijriMonthName,
            hijriYear,
            hijriLabel: `${hijriDay} ${hijriMonthName} ${hijriYear} هـ`,
            timings,
            source: 'api',
            cityName: coords ? 'موقعك الحالي (GPS)' : city.city,
          };
          storage.setCachedPrayer(cacheKey, result);
          return result;
        }
      }
    } catch {
      // fall through to offline calculation
    }
  }

  const offlineTimings = applyDst(
    calculateOfflinePrayerTimes(lat, lng, tzOffset, now, city.method)
  );
  const result: PrayerTimesData = {
    dateKey,
    gregorianLabel,
    hijriDay: localHijri.day,
    hijriMonth: localHijri.month,
    hijriMonthName: localHijri.monthName,
    hijriYear: localHijri.year,
    hijriLabel: localHijri.label,
    timings: offlineTimings,
    source: 'offline',
    cityName: coords ? 'موقعك الحالي (حساب محلي)' : city.city,
  };
  return result;
}

export function getNextPrayerInfo(
  timings: Record<PrayerKey, string>,
  now: Date = new Date()
): {
  key: Exclude<PrayerKey, 'Sunrise'>;
  name: string;
  time: string;
  remainingText: string;
  remainingSeconds: number;
} {
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  for (const key of OBLIGATORY_PRAYERS) {
    const [h, m] = timings[key].split(':').map(Number);
    const pSec = h * 3600 + m * 60;
    if (pSec > nowSec) {
      const diff = pSec - nowSec;
      return {
        key,
        name: PRAYER_LABELS[key],
        time: timings[key],
        remainingSeconds: diff,
        remainingText: formatCountdown(diff),
      };
    }
  }

  // Next is tomorrow's Fajr
  const [fh, fm] = timings.Fajr.split(':').map(Number);
  const diff = 86400 - nowSec + fh * 3600 + fm * 60;
  return {
    key: 'Fajr',
    name: PRAYER_LABELS.Fajr,
    time: timings.Fajr,
    remainingSeconds: diff,
    remainingText: formatCountdown(diff),
  };
}

export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function formatTimeArabic12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const suffix = h >= 12 ? 'م' : 'ص';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

// Strict Seasonal Occasion Engine: ONLY returns occasions within 10 days before start through end day!
const SEASONAL_CATALOG: Array<Omit<SeasonalOccasion, 'daysUntil' | 'isActiveNow'>> = [
  {
    id: 'ramadan',
    title: 'شهر رمضان المبارك',
    subtitle: 'شهر القرآن والصيام والقيام والرحمة',
    hijriMonth: 9,
    hijriStartDay: 1,
    hijriEndDay: 30,
    description: 'دليلك المتكامل في شهر رمضان: الإمساكية ومواقيت السحور والإفطار، متابعة الصيام، ختمة رمضان، العشر الأواخر وليلة القدر، وزكاة الفطر.',
    highlights: [
      { title: 'السحور والإفطار', detail: 'الإمساك قبل أذان الفجر بقليل، والإفطار عند غروب الشمس (أذان المغرب).' },
      { title: 'العشر الأواخر وليلة القدر', detail: 'تحرّوا ليلة القدر في الوتر من العشر الأواخر (21، 23، 25، 27، 29).' },
      { title: 'زكاة الفطر', detail: 'تُخرج صاعًا من طعام (أو قيمتها عند من يأخذ بقول الحنفية) قبل صلاة العيد.' },
      { title: 'أحكام الصيام', detail: 'النية قبل الفجر، الإمساك عن المفطرات من طلوع الفجر إلى غروب الشمس.' },
    ],
    duas: [
      { text: 'اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي', source: 'سنن الترمذي (صحيح) — دعاء ليلة القدر' },
      { text: 'ذَهَبَ الظَّمَأُ وَابْتَلَّتِ الْعُرُوقُ، وَثَبَتَ الأَجْرُ إِنْ شَاءَ اللهُ', source: 'سنن أبي داود (حسن) — عند الإفطار' },
    ],
  },
  {
    id: 'eid-fitr',
    title: 'عيد الفطر المبارك',
    subtitle: 'فرحة إتمام الصيام وشكر الله',
    hijriMonth: 10,
    hijriStartDay: 1,
    hijriEndDay: 3,
    description: 'أيام فرح وشكر وصلة رحم، يُستحب فيها إخراج زكاة الفطر قبل الصلاة، والتكبير، والغسل والتطيب، وحضور صلاة العيد.',
    highlights: [
      { title: 'التكبير', detail: 'من غروب شمس آخر يوم في رمضان حتى خروج الإمام لصلاة العيد.' },
      { title: 'صلاة العيد', detail: 'ركعتان دون أذان ولا إقامة، بزوائد تكبير في الركعتين.' },
      { title: 'سنن العيد', detail: 'أكل تمرات وتراً قبل الخروج، والتطيب، ومخالفة الطريق ذهابًا وإيابًا.' },
    ],
    duas: [
      { text: 'تَقَبَّلَ اللَّهُ مِنَّا وَمِنْكُمْ', source: 'تهنئة ثابتة عن جمع من الصحابة رضي الله عنهم' },
    ],
  },
  {
    id: 'hajj-arafah',
    title: 'موسم الحج وعشر ذي الحجة ويوم عرفة',
    subtitle: 'أعظم أيام الدنيا',
    hijriMonth: 12,
    hijriStartDay: 1,
    hijriEndDay: 9,
    description: 'ما من أيام العمل الصالح فيها أحب إلى الله من هذه الأيام العشر. وفيها يوم عرفة (9 ذو الحجة) الذي يُكفّر صيامه سنة ماضية وسنة قادمة لغير الحاج.',
    highlights: [
      { title: 'صيام يوم عرفة', detail: 'لغير الحاج يكفر سنتين: السنة الماضية والسنة القابلة (صحيح مسلم).' },
      { title: 'الإكثار من الذكر', detail: 'أكثروا فيها من التهليل والتكبير والتحميد.' },
      { title: 'شعيرة الأضحية', detail: 'من السنن المؤكدة لمن قدر عليها، ويُذبح وقتها بعد صلاة عيد الأضحى.' },
    ],
    duas: [
      { text: 'خَيْرُ الدُّعَاءِ دُعَاءُ يَوْمِ عَرَفَةَ، وَخَيْرُ مَا قُلْتُ أَنَا وَالنَّبِيُّونَ مِنْ قَبْلِي: لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ', source: 'موطأ مالك والترمذي (حسن)' },
    ],
  },
  {
    id: 'eid-adha',
    title: 'عيد الأضحى المبارك وأيام التشريق',
    subtitle: 'أيام أكل وشرب وذكر لله',
    hijriMonth: 12,
    hijriStartDay: 10,
    hijriEndDay: 13,
    description: 'يبدأ بيوم النحر (10 ذي الحجة) وتتلوه أيام التشريق الثلاثة، يُشرع فيها التكبير المقيد دبر الصلوات، وذبح الأضحية، وصلة الأرحام.',
    highlights: [
      { title: 'صلاة عيد الأضحى', detail: 'يُستحب التبكير إليها وتأخير الأكل حتى يعود من الصلاة ويأكل من أضحيته.' },
      { title: 'التكبير المقيد', detail: 'يستمر حتى عصر آخر أيام التشريق (13 ذو الحجة).' },
    ],
    duas: [
      { text: 'اللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ، لَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، اللَّهُ أَكْبَرُ وَلِلَّهِ الْحَمْدُ', source: 'صيغة تكبير مأثورة' },
    ],
  },
  {
    id: 'ashura',
    title: 'شهر الله المحرم ويوم عاشوراء',
    subtitle: 'العاشر من المحرم وصيامه',
    hijriMonth: 1,
    hijriStartDay: 9,
    hijriEndDay: 11,
    description: 'أفضل الصيام بعد رمضان شهر الله المحرم. وصيام يوم عاشوراء (10 محرم) يُكفّر السنة الماضية، ويُستحب صيام تاسوعاء معه مخالفةً لليهود.',
    highlights: [
      { title: 'فضل عاشوراء', detail: 'صام النبي ﷺ يوم عاشوراء شكرًا لله على نجاة موسى عليه السلام وقومه.' },
      { title: 'مرتبة الصيام', detail: 'يُستحب صيام التاسع والعاشر معًا.' },
    ],
    duas: [
      { text: 'صِيَامُ يَوْمِ عَاشُورَاءَ، أَحْتَسِبُ عَلَى اللَّهِ أَنْ يُكَفِّرَ السَّنَةَ الَّتِي قَبْلَهُ', source: 'صحيح مسلم' },
    ],
  },
  {
    id: 'mawlid',
    title: 'ذكرى المولد النبوي الشريف (معلومات تاريخية)',
    subtitle: 'شهر ربيع الأول — قراءة في السيرة العطرة',
    hijriMonth: 3,
    hijriStartDay: 12,
    hijriEndDay: 12,
    description: 'فرصة لتدارس سيرة النبي ﷺ وشمائله ومضاعفة الصلاة عليه، مع عرض المعلومات التاريخية الثابتة بأمانة ودون مخالفات شرعية.',
    highlights: [
      { title: 'الاتباع الحق', detail: 'أعظم محبة للنبي ﷺ تكون باتباع سنته والتحلي بأخلاقه وكثرة الصلاة عليه.' },
      { title: 'الصلاة الإبراهيمية', detail: 'من صلى عليّ صلاة صلى الله عليه بها عشرًا (صحيح مسلم).' },
    ],
    duas: [
      { text: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وَعَلَى آلِ مُحَمَّدٍ كَمَا صَلَّيْتَ عَلَى إِبْرَاهِيمَ وَعَلَى آلِ إِبْرَاهِيمَ إِنَّكَ حَمِيدٌ مَجِيدٌ', source: 'متفق عليه' },
    ],
  },
];

// Calculate approximate days in Hijri calendar (30/29 alternating) from current hijri date to target date
function hijriDayOfYear(month: number, day: number): number {
  let total = 0;
  for (let m = 1; m < month; m++) {
    total += m % 2 === 1 ? 30 : 29;
  }
  return total + day;
}

export function getActiveOrUpcomingOccasions(
  hijriMonth: number,
  hijriDay: number
): SeasonalOccasion[] {
  const currentDOY = hijriDayOfYear(hijriMonth, hijriDay);
  const yearLength = 354;
  const results: SeasonalOccasion[] = [];

  for (const occ of SEASONAL_CATALOG) {
    const startDOY = hijriDayOfYear(occ.hijriMonth, occ.hijriStartDay);
    const endDOY = hijriDayOfYear(occ.hijriMonth, occ.hijriEndDay);

    if (currentDOY >= startDOY && currentDOY <= endDOY) {
      results.push({ ...occ, daysUntil: 0, isActiveNow: true });
    } else {
      let diff = startDOY - currentDOY;
      if (diff < 0) diff += yearLength;
      if (diff >= 1 && diff <= 10) {
        results.push({ ...occ, daysUntil: diff, isActiveNow: false });
      }
    }
  }
  return results;
}
