export interface RealDhikrVoice {
  id: string;
  name: string;
  reciter: string;
  phraseLabel: string;
  url: string;
  rawResName: string;
  durationSec: number;
  matchKeywords: string[];
}

export const REAL_DHIKR_VOICES: RealDhikrVoice[] = [
  {
    id: 'salawat-barzawi',
    name: 'اللهم صلِّ وسلّم وبارك على سيدنا محمد',
    reciter: 'صوت خاشع (مرة واحدة)',
    phraseLabel: 'اللهم صلِّ وسلّم وبارك على سيدنا محمد',
    url: '/audio/dhikr-salawat-barzawi.mp3',
    rawResName: 'dhikr_salawat_barzawi',
    durationSec: 9.2,
    matchKeywords: ['وبارك', 'صلِّ وسلّم وبارك', 'صل وسلم وبارك'],
  },
  {
    id: 'salawat-short',
    name: 'اللهم صلِّ وسلّم على سيّدنا محمد',
    reciter: 'صوت خاشع (مرة واحدة)',
    phraseLabel: 'اللهم صلِّ وسلّم على سيّدنا محمد',
    url: '/audio/dhikr-salawat-short.mp3',
    rawResName: 'dhikr_salawat_short',
    durationSec: 6.0,
    matchKeywords: ['صل', 'صلاة', 'النبي', 'محمد', 'رسول'],
  },
  {
    id: 'subhanallah',
    name: 'سبحان الله وبحمده، سبحان الله العظيم',
    reciter: 'صوت خاشع (مرة واحدة)',
    phraseLabel: 'سبحان الله وبحمده، سبحان الله العظيم',
    url: '/audio/dhikr-subhanallah.mp3',
    rawResName: 'dhikr_subhanallah',
    durationSec: 8.6,
    matchKeywords: ['سبحان', 'تسبيح', 'وبحمده', 'العظيم'],
  },
  {
    id: 'istighfar',
    name: 'أستغفر الله العظيم وأتوب إليه',
    reciter: 'صوت خاشع (مرة واحدة)',
    phraseLabel: 'أستغفر الله العظيم وأتوب إليه',
    url: '/audio/dhikr-istighfar.mp3',
    rawResName: 'dhikr_istighfar',
    durationSec: 6.3,
    matchKeywords: ['استغفر الله العظيم', 'أستغفر الله العظيم', 'استغفر', 'أستغفر', 'أتوب', 'اتوب'],
  },
  {
    id: 'istighfar-calm',
    name: 'أستغفر الله الحي القيوم وأتوب إليه',
    reciter: 'صوت خاشع (مرة واحدة)',
    phraseLabel: 'أستغفر الله الذي لا إله إلا هو الحي القيوم وأتوب إليه',
    url: '/audio/dhikr-istighfar-calm.mp3',
    rawResName: 'dhikr_istighfar_calm',
    durationSec: 10.8,
    matchKeywords: ['الحي القيوم', 'لا إله إلا هو الحي'],
  },
  {
    id: 'tahlil',
    name: 'لا إله إلا الله وحده لا شريك له...',
    reciter: 'صوت خاشع (مرة واحدة)',
    phraseLabel: 'لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير',
    url: '/audio/dhikr-tahlil.mp3',
    rawResName: 'dhikr_tahlil',
    durationSec: 17.3,
    matchKeywords: ['لا إله إلا الله', 'لا اله الا الله', 'وحده لا شريك', 'له الملك'],
  },
  {
    id: 'hamd',
    name: 'الحمد لله حمدًا كثيرًا طيبًا مباركًا فيه',
    reciter: 'صوت خاشع (مرة واحدة)',
    phraseLabel: 'الحمد لله حمدًا كثيرًا طيبًا مباركًا فيه',
    url: '/audio/dhikr-hamd.mp3',
    rawResName: 'dhikr_hamd',
    durationSec: 8.7,
    matchKeywords: ['الحمد لله', 'حمدا', 'حمدًا', 'مباركا', 'مباركًا'],
  },
  {
    id: 'hawqala',
    name: 'لا حول ولا قوة إلا بالله العلي العظيم',
    reciter: 'صوت خاشع (مرة واحدة)',
    phraseLabel: 'لا حول ولا قوة إلا بالله العلي العظيم',
    url: '/audio/dhikr-hawqala.mp3',
    rawResName: 'dhikr_hawqala',
    durationSec: 8.5,
    matchKeywords: ['لا حول', 'ولا قوة', 'العلي العظيم', 'حوقلة'],
  },
];

export function getRealDhikrVoice(id?: string): RealDhikrVoice {
  return REAL_DHIKR_VOICES.find((v) => v.id === id) || REAL_DHIKR_VOICES[1];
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
  // Check longer/more specific phrases first so "الحي القيوم" matches istighfar-calm before short istighfar
  if (clean.includes('الحي') || clean.includes('القيوم')) {
    return getRealDhikrVoice('istighfar-calm');
  }
  if (clean.includes('وبارك')) {
    return getRealDhikrVoice('salawat-barzawi');
  }
  for (const v of REAL_DHIKR_VOICES) {
    if (v.matchKeywords.some((kw) => clean.includes(kw))) {
      return v;
    }
  }
  return REAL_DHIKR_VOICES[1];
}
