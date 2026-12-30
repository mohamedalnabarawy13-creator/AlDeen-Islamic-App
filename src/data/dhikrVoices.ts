export interface RealDhikrVoice {
  id: string;
  name: string;
  reciter: string;
  phraseLabel: string;
  url: string;
  rawResName: string;
  durationSec: number;
  isShort?: boolean;
  matchKeywords: string[];
}

export const REAL_DHIKR_VOICES: RealDhikrVoice[] = [
  {
    id: 'salawat-fast',
    name: 'اللهم صلِّ على سيّدنا محمد',
    reciter: 'صوت رقيق سريع بأسلوب المساجد',
    phraseLabel: 'اللهم صلِّ على سيّدنا محمد',
    url: '/audio/dhikr-salawat-fast.mp3',
    rawResName: 'dhikr_salawat_fast',
    durationSec: 3.2,
    isShort: true,
    matchKeywords: ['صل على سيدنا محمد', 'صلِّ على سيّدنا محمد', 'صل على محمد', 'اللهم صل'],
  },
  {
    id: 'salawat-short',
    name: 'اللهم صلِّ وسلّم على سيّدنا محمد',
    reciter: 'صوت رقيق عذب بأسلوب المساجد',
    phraseLabel: 'اللهم صلِّ وسلّم على سيّدنا محمد',
    url: '/audio/dhikr-salawat-short.mp3',
    rawResName: 'dhikr_salawat_short',
    durationSec: 4.8,
    isShort: true,
    matchKeywords: ['صل وسلم', 'صلِّ وسلّم', 'صلاة على النبي'],
  },
  {
    id: 'salawat-mosque',
    name: 'اللهم صلِّ وسلّم وبارك على سيّدنا محمد وعلى آله وصحبه أجمعين',
    reciter: 'صيغة المساجد العذبة الرقيقة',
    phraseLabel: 'اللهم صلِّ وسلّم وبارك على سيّدنا محمد وعلى آله وصحبه أجمعين',
    url: '/audio/dhikr-salawat-mosque.mp3',
    rawResName: 'dhikr_salawat_mosque',
    durationSec: 7.9,
    isShort: true,
    matchKeywords: ['وعلى آله وصحبه', 'وعلى اله وصحبه', 'وصحبه أجمعين', 'صيغة المساجد'],
  },
  {
    id: 'subhanallah-only',
    name: 'سبحان الله',
    reciter: 'صوت رقيق سريع (مرة واحدة)',
    phraseLabel: 'سبحان الله',
    url: '/audio/dhikr-subhanallah-only.mp3',
    rawResName: 'dhikr_subhanallah_only',
    durationSec: 1.7,
    isShort: true,
    matchKeywords: ['سبحان الله'],
  },
  {
    id: 'subhanallah',
    name: 'سبحان الله وبحمده',
    reciter: 'صوت رقيق سريع (مرة واحدة)',
    phraseLabel: 'سبحان الله وبحمده',
    url: '/audio/dhikr-subhanallah.mp3',
    rawResName: 'dhikr_subhanallah',
    durationSec: 2.5,
    isShort: true,
    matchKeywords: ['سبحان الله وبحمده', 'وبحمده', 'تسبيح'],
  },
  {
    id: 'alhamdulillah',
    name: 'الحمد لله',
    reciter: 'صوت رقيق سريع (مرة واحدة)',
    phraseLabel: 'الحمد لله',
    url: '/audio/dhikr-alhamdulillah.mp3',
    rawResName: 'dhikr_alhamdulillah',
    durationSec: 1.4,
    isShort: true,
    matchKeywords: ['الحمد لله'],
  },
  {
    id: 'allahuakbar',
    name: 'الله أكبر',
    reciter: 'صوت رقيق عذب (مرة واحدة)',
    phraseLabel: 'الله أكبر',
    url: '/audio/dhikr-allahuakbar.mp3',
    rawResName: 'dhikr_allahuakbar',
    durationSec: 3.3,
    isShort: true,
    matchKeywords: ['الله أكبر', 'الله اكبر', 'تكبير'],
  },
  {
    id: 'astaghfirullah',
    name: 'أستغفر الله',
    reciter: 'صوت رقيق سريع (مرة واحدة)',
    phraseLabel: 'أستغفر الله',
    url: '/audio/dhikr-astaghfirullah.mp3',
    rawResName: 'dhikr_astaghfirullah',
    durationSec: 1.5,
    isShort: true,
    matchKeywords: ['أستغفر الله', 'استغفر الله'],
  },
  {
    id: 'istighfar',
    name: 'أستغفر الله العظيم وأتوب إليه',
    reciter: 'صوت خاشع (مرة واحدة)',
    phraseLabel: 'أستغفر الله العظيم وأتوب إليه',
    url: '/audio/dhikr-istighfar.mp3',
    rawResName: 'dhikr_istighfar',
    durationSec: 6.3,
    matchKeywords: ['استغفر الله العظيم', 'أستغفر الله العظيم', 'أتوب إليه', 'اتوب اليه'],
  },
  {
    id: 'salawat-barzawi',
    name: 'اللهم صلِّ وسلّم وبارك على سيدنا محمد',
    reciter: 'صوت خاشع (مرة واحدة)',
    phraseLabel: 'اللهم صلِّ وسلّم وبارك على سيدنا محمد',
    url: '/audio/dhikr-salawat-barzawi.mp3',
    rawResName: 'dhikr_salawat_barzawi',
    durationSec: 9.1,
    matchKeywords: ['وبارك على سيدنا', 'صل وسلم وبارك', 'صلِّ وسلّم وبارك'],
  },
  {
    id: 'hamd',
    name: 'الحمد لله حمدًا كثيرًا طيبًا مباركًا فيه',
    reciter: 'صوت خاشع (مرة واحدة)',
    phraseLabel: 'الحمد لله حمدًا كثيرًا طيبًا مباركًا فيه',
    url: '/audio/dhikr-hamd.mp3',
    rawResName: 'dhikr_hamd',
    durationSec: 8.7,
    matchKeywords: ['حمدًا كثيرًا', 'حمدا كثيرا', 'مباركًا فيه'],
  },
  {
    id: 'hawqala',
    name: 'لا حول ولا قوة إلا بالله العلي العظيم',
    reciter: 'صوت خاشع (مرة واحدة)',
    phraseLabel: 'لا حول ولا قوة إلا بالله العلي العظيم',
    url: '/audio/dhikr-hawqala.mp3',
    rawResName: 'dhikr_hawqala',
    durationSec: 8.5,
    matchKeywords: ['لا حول ولا قوة', 'العلي العظيم', 'حوقلة'],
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
    matchKeywords: ['لا إله إلا الله وحده', 'وحده لا شريك', 'له الملك'],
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
  const clean = (phrase || '').replace(/[\u064B-\u065F\u0670]/g, '').trim();

  // Exact/specific phrase matches first so short brisk clips match accurately
  if (clean.includes('الحي القيوم')) return getRealDhikrVoice('istighfar-calm');
  if (clean.includes('لا إله إلا الله') || clean.includes('لا اله الا الله')) {
    return getRealDhikrVoice('tahlil');
  }
  if (clean.includes('لا حول')) return getRealDhikrVoice('hawqala');
  if (clean.includes('وعلى اله وصحبه') || clean.includes('وعلى آله وصحبه') || clean.includes('وصحبه اجمعين') || clean.includes('وصحبه أجمعين')) {
    return getRealDhikrVoice('salawat-mosque');
  }
  if (clean.includes('وبارك')) return getRealDhikrVoice('salawat-barzawi');
  if (clean.includes('وسلم') && clean.includes('صل')) return getRealDhikrVoice('salawat-short');
  if (clean.includes('صل')) return getRealDhikrVoice('salawat-fast');
  if (clean.includes('وبحمده')) return getRealDhikrVoice('subhanallah');
  if (clean.includes('سبحان')) return getRealDhikrVoice('subhanallah-only');
  if (clean.includes('حمدا كثيرا') || clean.includes('مباركا فيه')) return getRealDhikrVoice('hamd');
  if (clean.includes('الحمد لله')) return getRealDhikrVoice('alhamdulillah');
  if (clean.includes('الله اكبر') || clean.includes('الله أكبر')) return getRealDhikrVoice('allahuakbar');
  if (clean.includes('استغفر الله العظيم') || clean.includes('أستغفر الله العظيم')) {
    return getRealDhikrVoice('istighfar');
  }
  if (clean.includes('استغفر') || clean.includes('أستغفر')) return getRealDhikrVoice('astaghfirullah');

  return REAL_DHIKR_VOICES[0];
}
