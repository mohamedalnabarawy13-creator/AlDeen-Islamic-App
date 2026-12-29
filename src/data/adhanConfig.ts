export type AdhanVoiceId = 'makkah' | 'madinah' | 'egypt' | 'alafasy';
export type AdhanBackgroundId = 'kaaba' | 'nabawi' | 'lake' | 'oasis';

export interface AdhanVoiceOption {
  id: AdhanVoiceId;
  name: string;
  subtitle: string;
  url: string;
  rawResName: string; // Android res/raw/<name>.mp3 (no extension)
  channelId: string;
}

export interface AdhanBackgroundOption {
  id: AdhanBackgroundId;
  name: string;
  subtitle: string;
  url: string;
}

export const ADHAN_VOICES: AdhanVoiceOption[] = [
  {
    id: 'makkah',
    name: 'أذان المسجد الحرام',
    subtitle: 'مكة المكرمة · تكبير خاشع مهيب',
    url: '/audio/adhan-makkah.mp3',
    rawResName: 'adhan_makkah',
    channelId: 'aldeen-adhan-makkah',
  },
  {
    id: 'madinah',
    name: 'أذان المسجد النبوي',
    subtitle: 'المدينة المنورة · نبرة هادئة روحانية',
    url: '/audio/adhan-madinah.mp3',
    rawResName: 'adhan_madinah',
    channelId: 'aldeen-adhan-madinah',
  },
  {
    id: 'egypt',
    name: 'الأذان المصري الأصيل',
    subtitle: 'الشيخ عبد الناصر حرك · صوت نديّ خاشع',
    url: '/audio/adhan-egypt.mp3',
    rawResName: 'adhan_egypt',
    channelId: 'aldeen-adhan-egypt',
  },
  {
    id: 'alafasy',
    name: 'الشيخ مشاري العفاسي',
    subtitle: 'أداء عذب مؤثر بجودة نقية عالية',
    url: '/audio/adhan-alafasy.mp3',
    rawResName: 'adhan_alafasy',
    channelId: 'aldeen-adhan-alafasy',
  },
];

export const ADHAN_BACKGROUNDS: AdhanBackgroundOption[] = [
  {
    id: 'kaaba',
    name: 'الكعبة المشرفة',
    subtitle: 'المسجد الحرام وقت الفجر',
    url: '/images/adhan-kaaba.jpg',
  },
  {
    id: 'nabawi',
    name: 'المسجد النبوي',
    subtitle: 'القبة الخضراء عند الغروب',
    url: '/images/adhan-nabawi.jpg',
  },
  {
    id: 'lake',
    name: 'طبيعة وبحيرة هادئة',
    subtitle: 'إشراقة الفجر على الجبال',
    url: '/images/adhan-nature-lake.jpg',
  },
  {
    id: 'oasis',
    name: 'واحة ونخيل',
    subtitle: 'شروق الشمس فوق الرمال',
    url: '/images/adhan-nature-oasis.jpg',
  },
];

export function getAdhanVoice(id?: string): AdhanVoiceOption {
  return ADHAN_VOICES.find((v) => v.id === id) || ADHAN_VOICES[0];
}

export function getAdhanBackground(id?: string): AdhanBackgroundOption {
  return ADHAN_BACKGROUNDS.find((b) => b.id === id) || ADHAN_BACKGROUNDS[0];
}
