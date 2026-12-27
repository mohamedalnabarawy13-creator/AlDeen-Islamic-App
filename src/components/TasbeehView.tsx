import React, { useEffect, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Plus,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TASBEEH_PHRASES } from '../data/duasData';
import { prefetchSpeech, SALAWAT_STYLE, speakDhikrInstant } from '../services/fastSpeech';
import { storage } from '../services/storage';
import { UserSettings } from '../types/app';
import { PageHeader } from './CommonUI';

const TARGETS = [33, 99, 100, 0] as const; // 0 = open

export function TasbeehView({
  settings,
  onUpdateSettings,
  onOpenReminders,
  onBack,
}: {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onOpenReminders?: () => void;
  onBack?: () => void;
}) {
  const [tasbeeh, setTasbeeh] = useState(() => storage.getTasbeehState());
  const [customPhrase, setCustomPhrase] = useState('');
  const [useCustom, setUseCustom] = useState(false);
  const [pulse, setPulse] = useState(false);
  const [justFinished, setJustFinished] = useState(false);

  const voiceEnabled = settings.tasbeehVoiceEnabled ?? true;
  const activePhrase =
    useCustom && customPhrase.trim()
      ? customPhrase.trim()
      : TASBEEH_PHRASES[tasbeeh.phraseIdx] || TASBEEH_PHRASES[0];

  // Silently prefetch natural Gemini WAV for active phrase so every tap replays instantaneously
  useEffect(() => {
    if (voiceEnabled && activePhrase) {
      prefetchSpeech(activePhrase, { style: SALAWAT_STYLE });
    }
  }, [activePhrase, voiceEnabled]);

  const handleTap = () => {
    const nextCount = tasbeeh.count + 1;
    const hitTarget = tasbeeh.target > 0 && nextCount === tasbeeh.target;
    const next = {
      ...tasbeeh,
      count: nextCount,
      total: tasbeeh.total + 1,
    };
    setTasbeeh(next);
    storage.saveTasbeehState(next);

    // Ultra-fast audio echo (<50ms response) + subtle haptic & chime
    speakDhikrInstant(activePhrase, voiceEnabled, hitTarget);

    setPulse(true);
    window.setTimeout(() => setPulse(false), 140);
    if (hitTarget) {
      setJustFinished(true);
      window.setTimeout(() => setJustFinished(false), 2600);
    }
  };

  const handleReset = () => {
    const next = { ...tasbeeh, count: 0 };
    setTasbeeh(next);
    storage.saveTasbeehState(next);
    setJustFinished(false);
  };

  const handleSelectPhrase = (idx: number) => {
    setUseCustom(false);
    const next = { ...tasbeeh, phraseIdx: idx, count: 0 };
    setTasbeeh(next);
    storage.saveTasbeehState(next);
    setJustFinished(false);
  };

  const handleSelectTarget = (target: number) => {
    const next = { ...tasbeeh, target };
    setTasbeeh(next);
    storage.saveTasbeehState(next);
  };

  const pct =
    tasbeeh.target > 0
      ? Math.min(100, Math.round((tasbeeh.count / tasbeeh.target) * 100))
      : 0;

  return (
    <div className="space-y-5 pb-10 max-w-2xl mx-auto">
      <PageHeader
        title="السبحة الإلكترونية الناطقة"
        subtitle={`إجمالي تسبيحاتك المحفوظة: ${tasbeeh.total.toLocaleString('ar-EG')}`}
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={() => onUpdateSettings({ tasbeehVoiceEnabled: !voiceEnabled })}
            className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
              voiceEnabled
                ? 'bg-[#064E3B] border-[#064E3B] text-[#F0D58B]'
                : 'border-[#064E3B]/20 dark:border-white/20 text-[#5B6F67] dark:text-[#9CB0A7]'
            }`}
          >
            {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>{voiceEnabled ? 'النطق الفوري: يعمل' : 'صامت'}</span>
          </button>
        }
      />

      {/* Luxury Emerald & Gold Sanctuary Tasbeeh Card */}
      <div className="ornate-emerald-card rounded-3xl p-5 sm:p-7 text-white space-y-6 islamic-geo-bg">
        {/* Phrase Chips */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-[#DFC389]">اختر الذكر الذي تريد ترديده:</p>
          <div className="flex flex-wrap gap-2">
            {TASBEEH_PHRASES.map((phrase, idx) => {
              const selected = !useCustom && tasbeeh.phraseIdx === idx;
              return (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => handleSelectPhrase(idx)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
                    selected
                      ? 'bg-[#F0D58B] text-[#05231B] border-[#F0D58B] font-bold'
                      : 'bg-white/8 text-white/90 border-white/15 hover:bg-white/15'
                  }`}
                >
                  {phrase}
                </button>
              );
            })}
          </div>

          {/* Optional Custom Dhikr Input */}
          <div className="flex gap-2 pt-1">
            <input
              type="text"
              value={customPhrase}
              onChange={(e) => {
                setCustomPhrase(e.target.value);
                if (e.target.value.trim()) setUseCustom(true);
              }}
              placeholder="أو اكتب ذكرًا خاصًا بك هنا..."
              className="flex-1 rounded-xl bg-white/10 border border-[#C5A059]/35 px-3.5 py-2 text-xs text-white placeholder:text-white/55 focus:outline-none focus:border-[#F0D58B]"
            />
            {customPhrase.trim() && (
              <button
                type="button"
                onClick={() => {
                  setUseCustom(true);
                  const next = { ...tasbeeh, count: 0 };
                  setTasbeeh(next);
                  storage.saveTasbeehState(next);
                }}
                className="px-3 rounded-xl bg-[#C5A059] text-[#05231B] text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>اعتماد</span>
              </button>
            )}
          </div>
        </div>

        {/* Active Dhikr Banner */}
        <div className="rounded-2xl bg-black/25 border border-[#C5A059]/35 px-4 py-3 text-center space-y-1">
          <p className="text-lg sm:text-2xl font-display font-bold text-[#F5DE9E] leading-relaxed">
            {activePhrase}
          </p>
          <div className="ornate-gold-divider text-[#DFC389]/80 text-[10px]">✦</div>
        </div>

        {/* Big Instant-Echo Tap Circle */}
        <div className="relative flex flex-col items-center justify-center py-2">
          <button
            type="button"
            onClick={handleTap}
            className={`relative w-56 h-56 sm:w-64 sm:h-64 rounded-full bg-gradient-to-b from-[#0A5A44] to-[#04241B] border-[5px] border-[#DFC389] shadow-[0_0_40px_rgba(240,213,139,0.22)] flex flex-col items-center justify-center cursor-pointer select-none transition-transform duration-100 ${
              pulse ? 'scale-95 ring-8 ring-[#F0D58B]/35' : 'hover:scale-[1.02]'
            }`}
            aria-label={`اضغط لتسبيح ${activePhrase}`}
          >
            {/* Progress Ring Hint */}
            {tasbeeh.target > 0 && (
              <span
                className="absolute inset-1.5 rounded-full pointer-events-none"
                style={{
                  background: `conic-gradient(#F0D58B ${pct * 3.6}deg, rgba(255,255,255,0.08) 0deg)`,
                  WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 6px), #000 0)',
                  mask: 'radial-gradient(farthest-side, transparent calc(100% - 6px), #000 0)',
                }}
              />
            )}
            <span className="text-6xl sm:text-7xl font-bold tabular-nums text-white drop-shadow">
              {tasbeeh.count}
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[#F0D58B] mt-2 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              {tasbeeh.target > 0 ? `من ${tasbeeh.target} · اضغط للتسبيح` : 'اضغط للتسبيح'}
            </span>
          </button>

          {justFinished && (
            <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#F0D58B] text-[#05231B] text-xs font-bold shadow">
              <CheckCircle2 className="w-4 h-4" />
              <span>ما شاء الله! أتممت {tasbeeh.target} تسبيحة، تقبل الله منك</span>
            </div>
          )}
        </div>

        {/* Target Selector & Reset */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/15">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-[#DFC389] ml-1">الهدف:</span>
            {TARGETS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => handleSelectTarget(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums cursor-pointer border transition-colors ${
                  tasbeeh.target === t
                    ? 'bg-[#C5A059] text-[#05231B] border-[#C5A059]'
                    : 'bg-white/8 text-white/85 border-white/15 hover:bg-white/15'
                }`}
              >
                {t === 0 ? 'مفتوح' : t}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="min-h-[38px] px-4 rounded-xl border border-[#DFC389]/50 text-[#F5DE9E] text-xs font-semibold flex items-center gap-1.5 hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>تصفير العداد</span>
          </button>
        </div>
      </div>

      {onOpenReminders && (
        <button
          type="button"
          onClick={onOpenReminders}
          className="w-full p-4 rounded-2xl bg-white dark:bg-[#0F231C] border border-[#C5A059]/40 flex items-center justify-between gap-3 text-right hover:border-[#064E3B] cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-[#064E3B]/10 dark:bg-[#C5A059]/15 text-[#064E3B] dark:text-[#F0D58B] flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </span>
            <div>
              <p className="text-sm font-display font-bold">
                التذكير الصوتي بالصلاة على النبي ﷺ والذكر
              </p>
              <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                {settings.dhikrReminderEnabled
                  ? `مفعّل كل ${settings.dhikrReminderIntervalMin} دقيقة · ${settings.dhikrReminderRepeats} مرات`
                  : 'اضغط لضبط المدة والتكرار بصوت طبيعي هادئ'}
              </p>
            </div>
          </div>
          <span className="text-xs font-bold text-[#064E3B] dark:text-[#F0D58B] shrink-0">
            ضبط
          </span>
        </button>
      )}

      <p className="text-xs text-center text-[#5B6F67] dark:text-[#9CB0A7]">
        يتم حفظ الصوت الطبيعي للذكر المختار تلقائيًا ليُعاد تشغيله فورًا بصوت دافئ وهادئ عند كل ضغطة.
      </p>
    </div>
  );
}
