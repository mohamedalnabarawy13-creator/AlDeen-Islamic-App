import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BellOff,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  Play,
  Repeat,
  Smartphone,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { REAL_DHIKR_VOICES } from '../data/dhikrVoices';
import {
  ensureNativeNotificationReady,
  isNativeNotificationsAvailable,
  scheduleNativeDhikrNotifications,
} from '../services/nativeNotifications';
import { UserSettings } from '../types/app';
import { PageHeader } from './CommonUI';

const PRESET_PHRASES = [
  'اللهم صلِّ وسلّم على سيّدنا محمد',
  'سبحان الله وبحمده، سبحان الله العظيم',
  'أستغفر الله العظيم وأتوب إليه',
  'لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير',
  'الحمد لله حمدًا كثيرًا طيبًا مباركًا فيه',
  'لا حول ولا قوة إلا بالله العلي العظيم',
];

const INTERVAL_OPTIONS = [5, 10, 15, 20, 30, 60];
const REPEAT_OPTIONS = [1, 3, 5, 7, 10];

export function RepeatReminderView({
  settings,
  onUpdateSettings,
  onPreviewNow,
  onBack,
}: {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onPreviewNow: (phrase: string, repeats: number) => void;
  onBack?: () => void;
}) {
  // Exact 3-page sequential wizard:
  // 1: Choose duration & repeats -> 2: Choose/write dhikr -> 3: Done ("تم التفعيل")
  const [step, setStep] = useState<1 | 2 | 3>(() =>
    settings.dhikrReminderEnabled ? 3 : 1
  );

  const [draftMinutes, setDraftMinutes] = useState<number>(
    Math.max(1, Number(settings.dhikrReminderIntervalMin) || 10)
  );
  const [customMinutesInput, setCustomMinutesInput] = useState<string>(
    String(Math.max(1, Number(settings.dhikrReminderIntervalMin) || 10))
  );
  const [draftRepeats, setDraftRepeats] = useState<number>(
    Math.max(1, Math.min(10, Number(settings.dhikrReminderRepeats) || 3))
  );
  const [draftPhrases, setDraftPhrases] = useState<string[]>(
    settings.dhikrReminderPhrases && settings.dhikrReminderPhrases.length > 0
      ? settings.dhikrReminderPhrases
      : [PRESET_PHRASES[0]]
  );
  const [draftCustom, setDraftCustom] = useState<string>(
    settings.dhikrReminderCustomPhrase || ''
  );
  const [draftVoiceId, setDraftVoiceId] = useState<string>(
    settings.dhikrVoiceId || 'auto'
  );
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const previewAudioRef = React.useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      previewAudioRef.current?.pause();
    };
  }, []);

  const [activating, setActivating] = useState(false);
  const [statusNote, setStatusNote] = useState('');
  const [remainingSec, setRemainingSec] = useState(0);

  const isNative = isNativeNotificationsAvailable();
  const enabled = Boolean(settings.dhikrReminderEnabled);
  const activePool = [
    ...draftPhrases,
    ...(draftCustom.trim() ? [draftCustom.trim()] : []),
  ].filter(Boolean);
  const primaryPhrase = activePool[0] || PRESET_PHRASES[0];

  const [notifStatus, setNotifStatus] = useState<'granted' | 'default' | 'denied' | 'unsupported'>(() => {
    if (typeof window === 'undefined') return 'unsupported';
    if (!('Notification' in window)) return 'unsupported';
    return Notification.permission;
  });

  // Live countdown synced with App.tsx localStorage key 'aldeen_next_dhikr_at'
  useEffect(() => {
    if (!enabled) {
      setRemainingSec(0);
      return;
    }
    const targetKey = 'aldeen_next_dhikr_at';
    const intervalMs = Math.max(1, Number(settings.dhikrReminderIntervalMin) || 10) * 60_000;
    const readOrInit = () => {
      const saved = Number(localStorage.getItem(targetKey) || 0);
      if (saved > Date.now()) return saved;
      const next = Date.now() + intervalMs;
      localStorage.setItem(targetKey, String(next));
      return next;
    };
    const tick = () => {
      const target = readOrInit();
      setRemainingSec(Math.max(0, Math.ceil((target - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [enabled, settings.dhikrReminderIntervalMin]);

  const formatCountdown = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const togglePhrase = (phrase: string) => {
    setDraftPhrases((prev) =>
      prev.includes(phrase) ? prev.filter((p) => p !== phrase) : [...prev, phrase]
    );
  };

  const handleGoToStep2 = () => {
    const safeMin = Math.max(1, Math.min(720, Math.round(Number(customMinutesInput) || draftMinutes || 10)));
    setDraftMinutes(safeMin);
    setCustomMinutesInput(String(safeMin));
    setStep(2);
  };

  const handleActivateAndFinish = async () => {
    const safeMin = Math.max(1, Math.min(720, Math.round(draftMinutes || 10)));
    const finalPhrases = draftPhrases.length > 0 || draftCustom.trim()
      ? draftPhrases
      : [PRESET_PHRASES[0]];
    const finalCustom = draftCustom.trim();
    const pool = [...finalPhrases, ...(finalCustom ? [finalCustom] : [])].filter(Boolean);

    setActivating(true);
    setStatusNote('');

    try {
      const nextAt = Date.now() + safeMin * 60_000;
      localStorage.setItem('aldeen_next_dhikr_at', String(nextAt));

      onUpdateSettings({
        dhikrReminderEnabled: true,
        dhikrReminderIntervalMin: safeMin,
        dhikrReminderRepeats: draftRepeats,
        dhikrReminderPhrases: finalPhrases,
        dhikrReminderCustomPhrase: finalCustom,
        dhikrVoiceId: draftVoiceId,
      });

      if (isNative) {
        await ensureNativeNotificationReady();
        const ok = await scheduleNativeDhikrNotifications(true, safeMin, pool);
        setStatusNote(
          ok
            ? `سيصلك إشعار مرة واحدة كل ${safeMin} دقيقة حتى لو أغلقت التطبيق، ويختفي تلقائيًا بعد القراءة.`
            : 'تم التفعيل داخل التطبيق، يرجى تفعيل صلاحية الإشعارات من إعدادات الهاتف.'
        );
      } else {
        if ('Notification' in window && Notification.permission === 'default') {
          try {
            const perm = await Notification.requestPermission();
            setNotifStatus(perm);
          } catch {
            // ignore
          }
        }
        setStatusNote(
          `سيظهر التذكير ويُقرأ مرة واحدة كل ${safeMin} دقيقة ويختفي تلقائيًا دون الحاجة للضغط على أي زر.`
        );
      }

      setRemainingSec(safeMin * 60);
      setStep(3);
    } finally {
      setActivating(false);
    }
  };

  const handleDisable = async () => {
    onUpdateSettings({ dhikrReminderEnabled: false });
    localStorage.removeItem('aldeen_next_dhikr_at');
    if (isNative) {
      await scheduleNativeDhikrNotifications(false, draftMinutes, []).catch(() => {});
    }
    setStatusNote('');
    setStep(1);
  };

  return (
    <div className="space-y-5 pb-10 max-w-2xl mx-auto">
      <audio
        ref={previewAudioRef}
        onEnded={() => setPreviewingId(null)}
        onPause={() => setPreviewingId(null)}
      />
      <PageHeader
        title="التكرار"
        subtitle="إعداد بسيط في 3 خطوات — بصوت أشخاص حقيقيين خاشع (بدون ذكاء اصطناعي ويعمل بدون نت)"
        onBack={onBack}
      />

      {/* Clean 3-step indicator */}
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            [1, '١. المدة'],
            [2, '٢. الذكر'],
            [3, '٣. تم'],
          ] as const
        ).map(([num, label]) => {
          const isCurrent = step === num;
          const isDone = step > num || (num === 3 && step === 3);
          return (
            <button
              key={num}
              type="button"
              onClick={() => {
                if (num === 1) setStep(1);
                if (num === 2) handleGoToStep2();
                if (num === 3 && enabled) setStep(3);
              }}
              className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                isCurrent
                  ? 'bg-[#064E3B] text-[#F5DE9E] border-[#064E3B] shadow-sm'
                  : isDone
                  ? 'bg-[#F6F0E1] dark:bg-[#172B23] text-[#064E3B] dark:text-[#DFC389] border-[#C5A059]/60'
                  : 'bg-white dark:bg-[#0F231C] text-[#5B6F67] dark:text-[#9CB0A7] border-[#064E3B]/12 dark:border-white/12'
              }`}
            >
              {step > num && <Check className="w-3.5 h-3.5" />}
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* PAGE 1: Choose Duration & Repeats */}
      {step === 1 && (
        <div className="space-y-4">
          <div className="rounded-3xl p-5 sm:p-6 bg-white dark:bg-[#0F231C] border border-[#C5A059]/30 space-y-5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#064E3B]/10 dark:bg-[#C5A059]/15 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5 text-[#064E3B] dark:text-[#F5DE9E]" />
              </div>
              <div>
                <h2 className="text-lg font-display font-bold">اختر المدة بين كل تذكير</h2>
                <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                  سيأتي الإشعار الصوتي مرة واحدة كل مدة تختارها
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {INTERVAL_OPTIONS.map((m) => {
                const active = draftMinutes === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setDraftMinutes(m);
                      setCustomMinutesInput(String(m));
                    }}
                    className={`min-h-[50px] rounded-2xl border text-sm font-bold tabular-nums cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#064E3B] text-[#F5DE9E] border-[#064E3B] shadow-sm'
                        : 'bg-[#FAF9F5] dark:bg-[#0A1A14] border-[#064E3B]/15 dark:border-white/15 hover:border-[#C5A059]'
                    }`}
                  >
                    {m} دقيقة
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[#064E3B]/10 dark:border-white/10 space-y-2">
              <label className="text-xs font-semibold text-[#4A5E56] dark:text-[#BFD0C9] block">
                أو اكتب مدة أخرى بالدقائق:
              </label>
              <div className="flex items-center gap-2.5">
                <input
                  type="number"
                  min={1}
                  max={720}
                  value={customMinutesInput}
                  onChange={(e) => {
                    setCustomMinutesInput(e.target.value);
                    const n = Number(e.target.value);
                    if (n >= 1 && n <= 720) setDraftMinutes(Math.round(n));
                  }}
                  className="w-28 rounded-xl border border-[#064E3B]/20 dark:border-white/20 bg-[#FAF9F5] dark:bg-[#0A1A14] px-3 py-2.5 text-base font-bold tabular-nums text-center focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
                />
                <span className="text-sm text-[#5B6F67] dark:text-[#9CB0A7]">دقيقة</span>
              </div>
            </div>

            <div className="pt-3 border-t border-[#064E3B]/10 dark:border-white/10 space-y-2.5">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#064E3B] dark:text-[#DFC389]" />
                <h3 className="text-sm font-display font-bold">عدد مرات قراءة الذكر في التنبيه</h3>
              </div>
              <div className="flex flex-wrap gap-2">
                {REPEAT_OPTIONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setDraftRepeats(r)}
                    className={`min-h-[42px] px-5 rounded-xl border text-sm font-bold tabular-nums cursor-pointer ${
                      draftRepeats === r
                        ? 'bg-[#064E3B] text-[#F5DE9E] border-[#064E3B]'
                        : 'border-[#064E3B]/15 dark:border-white/15 bg-[#FAF9F5] dark:bg-[#0A1A14]'
                    }`}
                  >
                    {r}×
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleGoToStep2}
            className="w-full min-h-[54px] rounded-2xl bg-gradient-to-l from-[#064E3B] to-[#0A5A44] border border-[#C5A059]/60 text-[#F5DE9E] font-display font-bold text-base flex items-center justify-center gap-2 shadow-md cursor-pointer hover:brightness-105"
          >
            <span>التالي: اختيار الذكر</span>
            <ArrowLeft className="w-5 h-5" />
          </button>
        </div>
      )}

      {/* PAGE 2: Choose or Write Dhikr */}
      {step === 2 && (
        <div className="space-y-4">
          <div className="rounded-3xl p-5 sm:p-6 bg-white dark:bg-[#0F231C] border border-[#C5A059]/30 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#C5A059]/15 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5 text-[#8A6721] dark:text-[#F5DE9E]" />
              </div>
              <div>
                <h2 className="text-lg font-display font-bold">اختر الذكر أو اكتبه بنفسك</h2>
                <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                  سيُقرأ كل {draftMinutes} دقيقة · {draftRepeats} مرات ثم يختفي تلقائيًا
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold block text-[#064E3B] dark:text-[#DFC389]">
                اكتب ذكرك الخاص (اختياري):
              </label>
              <textarea
                rows={2}
                value={draftCustom}
                onChange={(e) => setDraftCustom(e.target.value)}
                placeholder="مثال: اللهم صلِّ وسلم وبارك على سيدنا محمد وعلى آله وصحبه أجمعين..."
                className="w-full rounded-2xl border border-[#064E3B]/20 dark:border-white/20 bg-[#FAF9F5] dark:bg-[#0A1A14] px-4 py-3 text-sm leading-7 focus:outline-none focus:ring-2 focus:ring-[#C5A059]"
              />
            </div>

            <div className="space-y-2.5 pt-2 border-t border-[#064E3B]/10 dark:border-white/10">
              <p className="text-xs font-bold text-[#4A5E56] dark:text-[#BFD0C9]">
                الأذكار الجاهزة (يمكنك اختيار أكثر من ذكر للتبديل بينها):
              </p>
              <div className="grid grid-cols-1 gap-2">
                {PRESET_PHRASES.map((phrase) => {
                  const active = draftPhrases.includes(phrase);
                  return (
                    <button
                      key={phrase}
                      type="button"
                      onClick={() => togglePhrase(phrase)}
                      className={`p-3.5 rounded-2xl border text-right text-sm leading-7 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        active
                          ? 'border-[#C5A059] bg-[#F6F0E1]/85 dark:bg-[#172B23] font-semibold'
                          : 'border-[#064E3B]/12 dark:border-white/12 hover:border-[#C5A059]/60'
                      }`}
                    >
                      <span>{phrase}</span>
                      <span
                        className={`w-6 h-6 rounded-full shrink-0 flex items-center justify-center border ${
                          active
                            ? 'bg-[#064E3B] border-[#064E3B] text-[#F5DE9E]'
                            : 'border-[#064E3B]/25 dark:border-white/25'
                        }`}
                      >
                        {active && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Real Human Reverent Dhikr Voice Picker (NO AI TTS) */}
            <div className="space-y-2.5 pt-3 border-t border-[#064E3B]/10 dark:border-white/10">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#064E3B] dark:text-[#DFC389]">
                  اختر صوت الذِّكر البشري الخاشع (بدون نت · بدون ذكاء اصطناعي):
                </p>
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => setDraftVoiceId('auto')}
                  className={`p-3 rounded-2xl border text-right text-xs flex items-center justify-between gap-2 cursor-pointer ${
                    draftVoiceId === 'auto'
                      ? 'border-[#C5A059] bg-[#064E3B] text-[#F5DE9E] font-bold'
                      : 'border-[#064E3B]/12 dark:border-white/12'
                  }`}
                >
                  <span>تلقائي — يختار الصوت البشري المطابق للذكر</span>
                  {draftVoiceId === 'auto' && <Check className="w-4 h-4 shrink-0" />}
                </button>
                {REAL_DHIKR_VOICES.map((v) => {
                  const active = draftVoiceId === v.id;
                  const isPrev = previewingId === v.id;
                  return (
                    <div
                      key={v.id}
                      className={`p-3 rounded-2xl border flex items-center justify-between gap-2 transition-colors ${
                        active
                          ? 'border-[#C5A059] bg-[#F6F0E1]/90 dark:bg-[#172B23]'
                          : 'border-[#064E3B]/12 dark:border-white/12'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setDraftVoiceId(v.id)}
                        className="flex-1 min-w-0 text-right cursor-pointer"
                      >
                        <p className="text-xs sm:text-sm font-bold truncate">{v.name}</p>
                        <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
                          {v.reciter} · {v.durationSec} ثانية · مدمج دون إنترنت
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const el = previewAudioRef.current;
                          if (!el) return;
                          if (isPrev) {
                            el.pause();
                            setPreviewingId(null);
                            return;
                          }
                          el.src = v.url;
                          el.currentTime = 0;
                          el.play()
                            .then(() => setPreviewingId(v.id))
                            .catch(() => setPreviewingId(null));
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#064E3B] text-[#F5DE9E] text-xs font-bold shrink-0 flex items-center gap-1 cursor-pointer"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>{isPrev ? 'إيقاف' : 'استماع'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="min-h-[54px] px-5 rounded-2xl border border-[#064E3B]/20 dark:border-white/20 bg-white dark:bg-[#0F231C] text-sm font-bold flex items-center gap-2 cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
              <span>السابق</span>
            </button>
            <button
              type="button"
              onClick={handleActivateAndFinish}
              disabled={activating || activePool.length === 0}
              className="flex-1 min-h-[54px] rounded-2xl bg-gradient-to-l from-[#064E3B] to-[#0A5A44] border border-[#C5A059]/60 text-[#F5DE9E] font-display font-bold text-base flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:opacity-50"
            >
              <span>{activating ? 'جارٍ التفعيل...' : 'التالي: تفعيل التكرار'}</span>
              <ArrowLeft className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* PAGE 3: Confirmation ("تم التفعيل") */}
      {step === 3 && (
        <div className="space-y-4">
          <div className="ornate-emerald-card rounded-3xl p-6 sm:p-7 text-white text-center space-y-5">
            <div className="w-16 h-16 rounded-full mx-auto bg-gradient-to-b from-[#F5DE9E] to-[#C5A059] text-[#05231B] flex items-center justify-center shadow-lg">
              <CheckCircle2 className="w-9 h-9" />
            </div>

            <div className="space-y-1">
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#F5DE9E]">
                تم التفعيل بنجاح
              </h2>
              <p className="text-xs sm:text-sm text-white/85">
                التذكير يعمل الآن مرة واحدة كل {settings.dhikrReminderIntervalMin} دقيقة ويُغلق تلقائيًا بعد قراءته
              </p>
            </div>

            {/* Summary box */}
            <div className="rounded-2xl bg-black/25 border border-[#DFC389]/35 p-4 text-right space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#DFC389] flex items-center gap-1.5 text-xs">
                  <Clock className="w-3.5 h-3.5" />
                  المدة
                </span>
                <span className="font-bold tabular-nums">
                  كل {settings.dhikrReminderIntervalMin} دقيقة
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#DFC389] flex items-center gap-1.5 text-xs">
                  <Repeat className="w-3.5 h-3.5" />
                  عدد القراءات
                </span>
                <span className="font-bold tabular-nums">
                  {settings.dhikrReminderRepeats} مرات في كل تنبيه
                </span>
              </div>
              <div className="pt-2 border-t border-white/10 space-y-1">
                <span className="text-[#DFC389] text-xs block">الذكر المختار:</span>
                <p className="font-display text-base font-bold text-[#F5DE9E] leading-relaxed">
                  {primaryPhrase}
                </p>
                {activePool.length > 1 && (
                  <p className="text-[11px] text-white/70">
                    و {activePool.length - 1} أذكار أخرى بالتناوب
                  </p>
                )}
              </div>
            </div>

            {/* Live Countdown */}
            <div className="rounded-2xl bg-white/10 border border-[#DFC389]/30 p-3.5 flex items-center justify-between">
              <span className="text-xs sm:text-sm text-white/90">التذكير القادم بعد</span>
              <span className="text-2xl font-bold text-[#F5DE9E] tabular-nums" dir="ltr">
                {formatCountdown(remainingSec)}
              </span>
            </div>

            {statusNote && (
              <p className="text-xs text-[#F5DE9E]/90 leading-6">{statusNote}</p>
            )}

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => onPreviewNow(primaryPhrase, settings.dhikrReminderRepeats || draftRepeats)}
                className="flex-1 min-w-[160px] min-h-[48px] px-4 rounded-xl bg-gradient-to-l from-[#F5DE9E] to-[#C5A059] text-[#05231B] text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>تجربة الصوت الآن</span>
              </button>
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[48px] px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-[#DFC389]/55 text-white text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
                <span>تعديل</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleDisable}
              className="mx-auto text-xs text-white/75 hover:text-white underline flex items-center gap-1.5 cursor-pointer pt-1"
            >
              <BellOff className="w-3.5 h-3.5" />
              <span>إيقاف التكرار</span>
            </button>
          </div>

          {/* Honest OS Note */}
          <div className="rounded-2xl p-4 bg-[#F6F0E1] dark:bg-[#142720] border border-[#C5A059]/35 flex items-start gap-3 text-xs leading-6 text-[#2B4038] dark:text-[#CEDAD5]">
            <Smartphone className="w-4 h-4 text-[#8A6721] dark:text-[#F0D58B] shrink-0 mt-1" />
            <div>
              {isNative ? (
                <p>
                  إشعارات الخلفية مفعّلة في تطبيق الأندرويد لتصلك حتى والتطبيق مغلق. تأكد من السماح بالإشعارات وإيقاف تقييد البطارية.
                </p>
              ) : (
                <p>
                  في المتصفح يعمل التنبيه الصوتي طالما التطبيق مفتوح (حالة الإشعارات: {notifStatus === 'granted' ? 'مسموح' : notifStatus === 'denied' ? 'مرفوض' : 'بانتظار الإذن'}). أما في <strong>تطبيق الأندرويد (APK)</strong> فتعمل التنبيهات حتى والتطبيق مغلق.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
