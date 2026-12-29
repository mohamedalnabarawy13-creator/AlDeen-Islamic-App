import { RadioStation } from '../types/app';
import { storage } from './storage';

export interface MushafAyah {
  number: number; // global 1..6236
  numberInSurah: number;
  text: string;
  surahNumber: number;
  surahName: string;
  surahRevelationType: string;
  surahAyahCount: number;
  juz: number;
  hizbQuarter: number;
  page: number;
  sajda: boolean;
}

export interface MushafPageData {
  page: number;
  juz: number;
  hizbQuarter: number;
  ayahs: MushafAyah[];
  source: 'api' | 'cache';
}

export async function fetchMushafPage(page: number): Promise<MushafPageData> {
  const clamped = Math.max(1, Math.min(604, Math.round(page)));
  const cached = storage.getCachedQuranPage<MushafPageData>(clamped);
  if (cached && cached.ayahs?.length > 0) {
    return { ...cached, source: 'cache' };
  }

  const res = await fetch(`https://api.alquran.cloud/v1/page/${clamped}/quran-uthmani`);
  if (!res.ok) {
    throw new Error('تعذر تحميل صفحة المصحف، تأكد من الاتصال بالإنترنت أو حمّل الصفحات مسبقًا.');
  }
  const json = await res.json();
  const rawAyahs = json?.data?.ayahs || [];
  if (!rawAyahs.length) {
    throw new Error('لم تُعثر بيانات لهذه الصفحة من المصدر المعتمد.');
  }

  const seenAyahs = new Set<number>();
  const ayahs: MushafAyah[] = [];
  for (const a of rawAyahs as Array<Record<string, any>>) {
    const num = Number(a.number || 0);
    if (!num || seenAyahs.has(num)) continue;
    seenAyahs.add(num);
    ayahs.push({
      number: num,
      numberInSurah: a.numberInSurah,
      text: a.text,
      surahNumber: a.surah?.number || 1,
      surahName: a.surah?.name || '',
      surahRevelationType: a.surah?.revelationType || 'Meccan',
      surahAyahCount: a.surah?.numberOfAyahs || 7,
      juz: a.juz || 1,
      hizbQuarter: a.hizbQuarter || 1,
      page: a.page || clamped,
      sajda: Boolean(a.sajda),
    });
  }

  const data: MushafPageData = {
    page: clamped,
    juz: ayahs[0].juz,
    hizbQuarter: ayahs[0].hizbQuarter,
    ayahs,
    source: 'api',
  };
  storage.setCachedQuranPage(clamped, data);
  return data;
}

export async function fetchAyahTafsirAndTranslation(globalAyahNumber: number): Promise<{
  tafsir: string;
  translation: string;
}> {
  const [tafRes, trRes] = await Promise.allSettled([
    fetch(`https://api.alquran.cloud/v1/ayah/${globalAyahNumber}/ar.muyassar`),
    fetch(`https://api.alquran.cloud/v1/ayah/${globalAyahNumber}/en.sahih`),
  ]);

  let tafsir = 'تعذر تحميل التفسير الميسر الآن. تأكد من اتصالك بالإنترنت.';
  let translation = '';

  if (tafRes.status === 'fulfilled' && tafRes.value.ok) {
    const j = await tafRes.value.json();
    tafsir = j?.data?.text || tafsir;
  }
  if (trRes.status === 'fulfilled' && trRes.value.ok) {
    const j = await trRes.value.json();
    translation = j?.data?.text || '';
  }
  return { tafsir, translation };
}

const VERIFIED_AYAH_RECITER_SLUGS: Record<string, { slug: string; label: string }> = {
  minshawi: { slug: 'ar.minshawi', label: 'الشيخ محمد صديق المنشاوي' },
  husary: { slug: 'ar.husary', label: 'الشيخ محمود خليل الحصري' },
  afasy: { slug: 'ar.alafasy', label: 'الشيخ مشاري راشد العفاسي' },
  maher: { slug: 'ar.mahermuaiqly', label: 'الشيخ ماهر المعيقلي' },
  ajmy: { slug: 'ar.ahmedajamy', label: 'الشيخ أحمد بن علي العجمي' },
};

export function getAyahReciterInfo(reciterId?: string): { slug: string; label: string; isFallback: boolean } {
  if (reciterId && VERIFIED_AYAH_RECITER_SLUGS[reciterId]) {
    return { ...VERIFIED_AYAH_RECITER_SLUGS[reciterId], isFallback: false };
  }
  return { ...VERIFIED_AYAH_RECITER_SLUGS.afasy, isFallback: Boolean(reciterId && reciterId !== 'afasy') };
}

export function getSingleAyahAudioUrl(globalAyahNumber: number, reciterId?: string): string {
  const { slug } = getAyahReciterInfo(reciterId);
  return `https://cdn.islamic.network/quran/audio/128/${slug}/${globalAyahNumber}.mp3`;
}

export async function searchQuranVerses(query: string): Promise<
  Array<{ surahNumber: number; surahName: string; numberInSurah: number; globalNumber: number; text: string }>
> {
  const q = query.trim();
  if (q.length < 2) return [];
  const res = await fetch(`https://api.alquran.cloud/v1/search/${encodeURIComponent(q)}/all/quran-simple-clean`);
  if (!res.ok) return [];
  const json = await res.json();
  const matches = json?.data?.matches || [];
  const seen = new Set<number>();
  const uniqueResults: Array<{
    surahNumber: number;
    surahName: string;
    numberInSurah: number;
    globalNumber: number;
    text: string;
  }> = [];

  for (const m of matches as Array<Record<string, any>>) {
    const globalNumber = Number(m.number || 0);
    if (!globalNumber || seen.has(globalNumber)) continue;
    seen.add(globalNumber);
    uniqueResults.push({
      surahNumber: m.surah?.number || 1,
      surahName: m.surah?.name || '',
      numberInSurah: m.numberInSurah || 1,
      globalNumber,
      text: m.text || '',
    });
    if (uniqueResults.length >= 25) break;
  }

  return uniqueResults;
}

// Verified live radio stations — Cairo & Saudi main stations placed at the very top!
export const DEFAULT_LIVE_RADIOS: RadioStation[] = [
  {
    id: 'cairo-quran-official',
    name: 'إذاعة القرآن الكريم من القاهرة (بث مباشر)',
    url: 'https://stream.radiojar.com/8s5u5tpdtwzuv',
    category: 'الإذاعات الرئيسية',
    country: 'مصر',
  },
  {
    id: 'saudi-quran-official',
    name: 'إذاعة القرآن الكريم من السعودية (بث مباشر)',
    url: 'https://stream.radiojar.com/0tpy1h0kxtzuv',
    category: 'الإذاعات الرئيسية',
    country: 'السعودية',
  },
  {
    id: 'mix-quran',
    name: 'إذاعة القرآن الكريم العامة (تلاوات متنوعة)',
    url: 'https://backup.qurango.net/radio/mix',
    category: 'بث مباشر رئيسي',
    country: 'العالم العربي',
  },
  {
    id: 'makkah-quran',
    name: 'إذاعة التراتيل المتواصلة (بث مباشر)',
    url: 'https://backup.qurango.net/radio/tarateel',
    category: 'تلاوات متواصلة',
    country: 'بث مباشر',
  },
  {
    id: 'minshawi-radio',
    name: 'إذاعة الشيخ محمد صديق المنشاوي (مجود)',
    url: 'https://backup.qurango.net/radio/mohammed_siddiq_alminshawi_mojawwad',
    category: 'قراء مصر',
    country: 'مصر',
  },
  {
    id: 'mustafa-radio',
    name: 'إذاعة الشيخ مصطفى إسماعيل (بث مباشر)',
    url: 'https://backup.qurango.net/radio/mustafa_ismail',
    category: 'قراء مصر',
    country: 'مصر',
  },
  {
    id: 'husary-radio',
    name: 'إذاعة الشيخ محمود خليل الحصري (مجود)',
    url: 'https://backup.qurango.net/radio/mahmoud_khalil_alhussary_mojawwad',
    category: 'قراء مصر',
    country: 'مصر',
  },
  {
    id: 'abdulbasit-radio',
    name: 'إذاعة الشيخ عبد الباسط عبد الصمد (مجود)',
    url: 'https://backup.qurango.net/radio/abdulbasit_abdulsamad_mojawwad',
    category: 'قراء مصر',
    country: 'مصر',
  },
  {
    id: 'alafasi-radio',
    name: 'إذاعة الشيخ مشاري راشد العفاسي (بث مباشر)',
    url: 'https://backup.qurango.net/radio/mishary_alafasi',
    category: 'العالم العربي',
    country: 'الكويت',
  },
  {
    id: 'tafseer-radio',
    name: 'إذاعة التفسير (بث مباشر)',
    url: 'https://backup.qurango.net/radio/tafseer',
    category: 'تفسير وعلوم القرآن',
    country: 'العالم العربي',
  },
];

export async function fetchLiveRadios(): Promise<RadioStation[]> {
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch('https://www.mp3quran.net/api/v3/radios?language=ar', {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!res.ok) return DEFAULT_LIVE_RADIOS;
    const json = await res.json();
    const seen = new Set<string>(DEFAULT_LIVE_RADIOS.map((d) => d.url.toLowerCase()));
    const list: RadioStation[] = [];
    for (const r of (json?.radios || []) as Array<{ id: number; name: string; url: string }>) {
      if (!r?.url) continue;
      const safeUrl = r.url.trim().replace(/^http:\/\//i, 'https://');
      const key = safeUrl.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        id: `mp3q-${r.id}`,
        name: r.name,
        url: safeUrl,
        category: 'إذاعة قرآنية مباشرة',
        country: 'بث مباشر',
      });
      if (list.length >= 28) break;
    }
    return [...DEFAULT_LIVE_RADIOS, ...list];
  } catch {
    return DEFAULT_LIVE_RADIOS;
  }
}

export function getKhatmaRangeForDay(day: number, totalDays: number): {
  startPage: number;
  endPage: number;
  pagesCount: number;
  startJuz: number;
  endJuz: number;
} {
  const TOTAL_PAGES = 604;
  const startPage = Math.floor(((day - 1) * TOTAL_PAGES) / totalDays) + 1;
  const endPage = day === totalDays ? TOTAL_PAGES : Math.floor((day * TOTAL_PAGES) / totalDays);
  const startJuz = Math.min(30, Math.floor(((startPage - 1) / TOTAL_PAGES) * 30) + 1);
  const endJuz = Math.min(30, Math.floor(((endPage - 1) / TOTAL_PAGES) * 30) + 1);
  return {
    startPage,
    endPage,
    pagesCount: Math.max(1, endPage - startPage + 1),
    startJuz,
    endJuz,
  };
}
