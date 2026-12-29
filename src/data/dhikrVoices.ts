export interface RealDhikrVoice {
  id: string;
  name: string;
  reciter: string;
  phraseLabel: string;
  url: string;
  durationSec: number;
  matchKeywords: string[];
}

export const REAL_DHIKR_VOICES: RealDhikrVoice[] = [
  {
    id: 'salawat-barzawi',
    name: 'الصلاة على النبي ﷺ (نبرة خاشعة)',
    reciter: 'مصطفى البرزاوي',
    phraseLabel: 'اللهم صلِّ وسلّم وبارك على سيدنا محمد',
    url: '/audio/dhikr-salawat-barzawi.mp3',
    durationSec: 16,
    matchKeywords: ['صل', 'صلاة', 'النبي', 'محمد', 'رسول'],
  },
  {
    id: 'salawat-short',
    name: 'تذكير الصلاة على النبي ﷺ (مختصر)',
    reciter: 'تسجيل بشري حقيقي',
    phraseLabel: 'اللهم صلِّ وسلّم على سيّدنا محمد',
    url: '/audio/dhikr-salawat-short.mp3',
    durationSec: 6,
    matchKeywords: ['صل', 'محمد', 'النبي'],
  },
  {
    id: 'subhanallah',
    name: 'سبحان الله وبحمده',
    reciter: 'تسجيل بشري خاشع',
    phraseLabel: 'سبحان الله وبحمده، سبحان الله العظيم',
    url: '/audio/dhikr-subhanallah.mp3',
    durationSec: 10,
    matchKeywords: ['سبحان', 'تسبيح', 'وبحمده', 'العظيم'],
  },
  {
    id: 'istighfar',
    name: 'أستغفر الله الحي القيوم',
    reciter: 'تسجيل بشري حقيقي',
    phraseLabel: 'أستغفر الله الذي لا إله إلا هو الحي القيوم وأتوب إليه',
    url: '/audio/dhikr-istighfar.mp3',
    durationSec: 12,
    matchKeywords: ['استغفر', 'أستغفر', 'القيوم', 'توب', 'مغفر'],
  },
  {
    id: 'istighfar-calm',
    name: 'أستغفر الله العظيم (هادئ وخاشع)',
    reciter: 'تسجيل بشري هادئ',
    phraseLabel: 'أستغفر الله العظيم وأتوب إليه',
    url: '/audio/dhikr-istighfar-calm.mp3',
    durationSec: 16,
    matchKeywords: ['استغفر', 'أستغفر', 'أتوب', 'اتوب'],
  },
];

export function getRealDhikrVoice(id?: string): RealDhikrVoice {
  return REAL_DHIKR_VOICES.find((v) => v.id === id) || REAL_DHIKR_VOICES[0];
}

export function pickDhikrAudioForPhrase(
  phrase: string,
  preferredVoiceId?: string
): RealDhikrVoice {
  if (preferredVoiceId && preferredVoiceId !== 'auto') {
    const found = REAL_DHIKR_VOICES.find((v) => v.id === preferredVoiceId);
    if (found) return found;
  }
  const clean = (phrase || '').trim();
  for (const v of REAL_DHIKR_VOICES) {
    if (v.matchKeywords.some((kw) => clean.includes(kw))) {
      return v;
    }
  }
  return REAL_DHIKR_VOICES[0];
}
