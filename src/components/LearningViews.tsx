import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  BookOpen,
  CheckCircle2,
  Clock,
  HelpCircle,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  UserRound,
  Volume2,
} from 'lucide-react';
import { MEMORIZE_PASSAGES, TAJWEED_LESSONS, TajweedLesson } from '../data/contentData';
import { apiUrl, safeParseJson } from '../services/api';
import { speakInstant, splitArabicWords, stopSpeech } from '../services/fastSpeech';
import { storage } from '../services/storage';
import { UserSettings } from '../types/app';
import { PageHeader } from './CommonUI';

interface TutorChunk {
  partTitle: string;
  spokenText: string;
  checkQuestion: string;
  simpleFallback: string;
}

// Helper to wrap the exact target word/phrase in a visible golden circle ring inside the Ayah
function renderHighlightedAyah(ayah: string, target: string) {
  if (!target || !ayah.includes(target)) {
    return <span>{ayah}</span>;
  }
  const idx = ayah.indexOf(target);
  const before = ayah.slice(0, idx);
  const after = ayah.slice(idx + target.length);
  return (
    <>
      <span>{before}</span>
      <span className="relative inline-flex items-center justify-center px-2.5 py-0.5 mx-0.5 rounded-full border-[3px] border-[#D4AF37] bg-[#F0D58B]/30 text-[#064E3B] dark:text-[#F5DE9E] shadow-[0_0_0_4px_rgba(212,175,55,0.2)] animate-pulse">
        {target}
      </span>
      <span>{after}</span>
    </>
  );
}

// Daily Interactive Tajweed Tutor with scheduled reminders, live speaking teacher, word-by-word reveal, "مش فاهم" / "كمّل", and circled Ayah spotlight
export function TajweedView({
  settings,
  onUpdateSettings,
  onBack,
}: {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onBack: () => void;
}) {
  const [doneIds, setDoneIds] = useState<string[]>(() => storage.getTajweedDone());
  const [active, setActive] = useState<TajweedLesson | null>(null);
  const [activeExampleIdx, setActiveExampleIdx] = useState(0);

  // Interactive teacher chunks state
  const [chunks, setChunks] = useState<TutorChunk[]>([]);
  const [chunkIdx, setChunkIdx] = useState(0);
  const [loadingTutor, setLoadingTutor] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeWordIdx, setActiveWordIdx] = useState(-1);
  const [showAllWords, setShowAllWords] = useState(false);
  const [showSimpleMode, setShowSimpleMode] = useState(false);
  const [explainLevel, setExplainLevel] = useState(0);
  const [deepText, setDeepText] = useState('');
  const [loadingDeep, setLoadingDeep] = useState(false);
  const [advanceNotice, setAdvanceNotice] = useState('');
  const [showCheck, setShowCheck] = useState(false);
  const [reminderStatus, setReminderStatus] = useState('');

  const stopFnRef = useRef<(() => void) | null>(null);
  const runIdRef = useRef(0);

  const userName = settings.name?.trim();
  const isFemale = settings.gender === 'female';

  const stopTutorAudio = useCallback(() => {
    runIdRef.current += 1;
    stopFnRef.current?.();
    stopFnRef.current = null;
    stopSpeech();
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      stopTutorAudio();
    };
  }, [stopTutorAudio]);

  const speakChunkText = useCallback(
    (text: string, question?: string) => {
      stopTutorAudio();
      const myRun = ++runIdRef.current;
      const words = splitArabicWords(text);
      setActiveWordIdx(0);
      setShowAllWords(false);
      setShowCheck(false);

      const full = question ? `${text}. ${question}` : text;
      stopFnRef.current = speakInstant(full, {
        rate: 0.96,
        onLoading: (l) => {
          if (myRun === runIdRef.current) setAudioLoading(l);
        },
        onStart: () => {
          if (myRun === runIdRef.current) {
            setAudioLoading(false);
            setIsSpeaking(true);
            setActiveWordIdx(0);
          }
        },
        onWordIndex: (wIdx) => {
          if (myRun !== runIdRef.current) return;
          if (wIdx < words.length) {
            setActiveWordIdx(wIdx);
          } else {
            setShowAllWords(true);
            setActiveWordIdx(words.length - 1);
          }
        },
        onEnd: () => {
          if (myRun !== runIdRef.current) return;
          setAudioLoading(false);
          setIsSpeaking(false);
          setShowAllWords(true);
          setActiveWordIdx(words.length - 1);
          setShowCheck(true);
        },
        onError: () => {
          if (myRun !== runIdRef.current) return;
          setAudioLoading(false);
          setIsSpeaking(false);
          setShowAllWords(true);
          setShowCheck(true);
        },
      });
    },
    [stopTutorAudio]
  );

  // Next Tajweed chunk audio is fetched on demand when the student taps Continue to preserve TTS quota.

  const buildLocalChunks = useCallback(
    (lesson: TajweedLesson): TutorChunk[] => {
      const ex = lesson.examples[0];
      const ask = userName
        ? isFemale
          ? `فاهمة الحتة دي يا ${userName} ولا نكمّل؟`
          : `فاهم الحتة دي يا ${userName} ولا نكمّل؟`
        : 'فاهم الجزء ده ولا نكمّل؟';
      return [
        {
          partTitle: 'الفكرة البسيطة',
          spokenText: lesson.paragraphs[0] || lesson.summary,
          checkQuestion: ask,
          simpleFallback: `ببساطة شديدة: ${lesson.summary} ركّز إنك تقرأ بهدوء وتسمع صوت الحرف واضح.`,
        },
        {
          partTitle: 'طريقة النطق',
          spokenText: lesson.paragraphs[1] || lesson.practiceTip,
          checkQuestion: ask,
          simpleFallback: `خد بالك من النصيحة دي: ${lesson.practiceTip}`,
        },
        {
          partTitle: 'التطبيق على الآية',
          spokenText: `شوف الكلمة اللي عليها الدائرة الذهبية في الآية: ${ex.highlightTarget}. ${ex.rulePoint}`,
          checkQuestion: userName
            ? isFemale
              ? `ممتازة يا ${userName}! تحبي تعيدي الدرس ولا تحدديه مكتمل؟`
              : `ممتاز يا ${userName}! تحب تعيد الدرس ولا تحدده مكتمل؟`
            : 'تحب تعيد التطبيق ولا تحدد الدرس مكتمل؟',
          simpleFallback: ex.highlightHint || ex.rulePoint,
        },
      ];
    },
    [isFemale, userName]
  );

  const startLesson = async (lesson: TajweedLesson) => {
    setActive(lesson);
    setActiveExampleIdx(0);
    setChunkIdx(0);
    setShowSimpleMode(false);
    setExplainLevel(0);
    setDeepText('');
    setAdvanceNotice('');
    setShowCheck(false);
    setLoadingTutor(true);

    const fallback = buildLocalChunks(lesson);
    const ex = lesson.examples[0];

    try {
      if (!navigator.onLine) throw new Error('offline');
      const res = await fetch(apiUrl('/api/tajweed/daily-tutor'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lessonTitle: lesson.title,
          lessonSummary: lesson.summary,
          targetAyah: ex.ayah,
          rulePoint: `${ex.highlightTarget}: ${ex.rulePoint}`,
          userProfile: {
            name: settings.name,
            age: settings.age,
            gender: settings.gender,
          },
        }),
      });
      const json = await safeParseJson<{ chunks?: TutorChunk[] }>(res);
      if (!res.ok || !Array.isArray(json.chunks) || json.chunks.length === 0) {
        throw new Error('fallback');
      }
      setChunks(json.chunks);
      setLoadingTutor(false);
      speakChunkText(json.chunks[0].spokenText, json.chunks[0].checkQuestion);
    } catch {
      setChunks(fallback);
      setLoadingTutor(false);
      speakChunkText(fallback[0].spokenText, fallback[0].checkQuestion);
    }
  };

  const handleCompleteAndNext = (currentId: string) => {
    const nextDone = doneIds.includes(currentId) ? doneIds : [...doneIds, currentId];
    setDoneIds(nextDone);
    storage.saveTajweedDone(nextDone);

    const curIdx = TAJWEED_LESSONS.findIndex((l) => l.id === currentId);
    const nextIdx = curIdx >= 0 ? (curIdx + 1) % TAJWEED_LESSONS.length : 0;
    const targetLesson = TAJWEED_LESSONS[nextIdx];

    stopTutorAudio();
    if (nextIdx === 0 && curIdx === TAJWEED_LESSONS.length - 1) {
      setAdvanceNotice('ما شاء الله! أتممت جميع دروس التجويد! جاري فتح الدرس الأول للمراجعة...');
    } else {
      setAdvanceNotice(`أحسنت! تم إتمام الدرس — انتقال تلقائي إلى: ${targetLesson.title}`);
    }

    window.setTimeout(() => {
      setAdvanceNotice('');
      startLesson(targetLesson);
    }, 950);
  };

  const handleNeedMoreHelp = async (
    lesson: TajweedLesson,
    chunk: TutorChunk,
    example: { ayah: string; highlightTarget: string; rulePoint: string; highlightHint?: string }
  ) => {
    const nextLevel = explainLevel + 1;
    setExplainLevel(nextLevel);
    setShowSimpleMode(true);
    setLoadingDeep(true);

    const pronoun = userName
      ? isFemale
        ? `يا ${userName}`
        : `يا ${userName}`
      : 'يا صديقي';

    const localLevels = [
      `ببساطة شديدة ${pronoun}: بص على الكلمة اللي عليها الدائرة الذهبية "${example.highlightTarget}". ${chunk.simpleFallback} واقف عليها لحظة بهدوء وقولها معايا: ${example.highlightTarget}. شفت أنا نطقتها إزاي؟ دلوقتي جرّب تنطقها معايا تاني!`,
      `ولا يهمك خالص، خليني أبسّطها أكتر خطوة بخطوة ${pronoun}: افتح فمك بهدوء وركّز على مخرج الحرف في كلمة "${example.highlightTarget}". ${example.highlightHint || example.rulePoint}. اسمعني ببطء: ${example.highlightTarget}... وقفنا عندها أهو! شفت أنا نطقتها إزاي؟ دلوقتي عيدها ببطء معايا!`,
      `ممتاز إنك بتسأل لحد ما تتقنها ${pronoun}! القاعدة العملية في "${lesson.title}": ${lesson.practiceTip}. طبّقها بالراحة على "${example.highlightTarget}" من غير استعجال: انطق الحرف، وقف عند موضع الحكم، وبعدين كمّل الآية. شفت أنا نطقتها إزاي؟ دلوقتي جرّب لوحدك مرة وهتظبط معاك إن شاء الله!`,
    ];
    const fallbackText = localLevels[(nextLevel - 1) % localLevels.length];

    let finalExplanation = fallbackText;
    if (navigator.onLine) {
      try {
        const res = await fetch(apiUrl('/api/tajweed/explain'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lessonTitle: lesson.title,
            selectedText: `المحاولة رقم ${nextLevel} (الطالب لسه مش فاهم وعايز تبسيط أعمق خطوة بخطوة والوقوف على كلمة "${example.highlightTarget}" مع شرح حركة اللسان والشفتين والنفس، وفي الآخر يقوله: شفت أنا نطقتها إزاي؟ جرّب معايا تاني!): ${chunk.spokenText}`,
            lessonContent: `${lesson.summary} — المثال: ${example.ayah} — الموضع: ${example.highlightTarget}: ${example.rulePoint}`,
          }),
        });
        const json = await safeParseJson<{ explanation?: string }>(res);
        if (res.ok && json.explanation?.trim()) {
          const clean = json.explanation.trim().replace(/[*#_`]/g, '');
          finalExplanation = clean.includes('شفت أنا نطقتها')
            ? clean
            : `${clean} شفت أنا نطقتها إزاي؟ دلوقتي جرّب تنطقها معايا تاني!`;
        }
      } catch {
        // use rich escalating fallback
      }
    }

    setDeepText(finalExplanation);
    setLoadingDeep(false);
    speakChunkText(finalExplanation, `فاهمها دلوقتي ولا نعيدها بطريقة أبسط كمان؟`);
  };

  const handleToggleReminder = async () => {
    const nextEnabled = !settings.tajweedReminderEnabled;
    if (nextEnabled && 'Notification' in window && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // ignore permission failure
      }
    }
    onUpdateSettings({ tajweedReminderEnabled: nextEnabled });
    setReminderStatus(
      nextEnabled
        ? `تم تفعيل التنبيه اليومي الساعة ${settings.tajweedReminderTime || '18:00'}`
        : 'تم إيقاف التنبيه اليومي للتجويد'
    );
  };

  const currentChunk = chunks[chunkIdx];
  const displayedText = currentChunk
    ? showSimpleMode
      ? deepText || currentChunk.simpleFallback
      : currentChunk.spokenText
    : '';
  const displayedWords = useMemo(() => splitArabicWords(displayedText), [displayedText]);
  const isLastChunk = chunkIdx >= chunks.length - 1;

  // Suggest today's lesson based on first unfinished lesson
  const nextLesson = TAJWEED_LESSONS.find((l) => !doneIds.includes(l.id)) || TAJWEED_LESSONS[0];

  if (active) {
    const isDone = doneIds.includes(active.id);
    const activeExample = active.examples[activeExampleIdx] || active.examples[0];

    return (
      <div className="space-y-4 pb-10 max-w-3xl mx-auto">
        <PageHeader
          title={active.title}
          subtitle={active.level}
          onBack={() => {
            stopTutorAudio();
            setActive(null);
          }}
        />

        {/* Interactive Speaking Teacher Card */}
        <div className="ornate-emerald-card rounded-3xl overflow-hidden text-white islamic-geo-bg">
          {/* Teacher Header with Animated Speaking Avatar */}
          <div className="p-5 flex items-center gap-4 border-b border-[#C5A059]/25">
            <div className="relative shrink-0">
              <div
                className={`w-16 h-16 rounded-full bg-gradient-to-b from-[#F2D583] to-[#C5A059] text-[#05231B] flex items-center justify-center shadow-lg border-2 border-white/40 transition-transform ${
                  isSpeaking ? 'scale-105' : ''
                }`}
              >
                <UserRound className="w-9 h-9" />
              </div>
              {isSpeaking && (
                <span className="absolute -inset-1.5 rounded-full border-2 border-[#F0D58B]/70 animate-ping pointer-events-none" />
              )}
            </div>

            <div className="flex-1 min-w-0">
              <p className="text-xs font-semibold text-[#E8CA7E] flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5" />
                <span>
                  {audioLoading
                    ? 'جارٍ تجهيز الصوت الطبيعي للمعلم...'
                    : isSpeaking
                    ? 'معلم التجويد يشرح لك الآن...'
                    : 'معلم التجويد التفاعلي جاهز'}
                </span>
              </p>
              <h2 className="text-base sm:text-lg font-display font-bold truncate">
                {currentChunk?.partTitle || active.title}
              </h2>
              <p className="text-[11px] text-white/75 tabular-nums">
                {chunks.length > 0 ? `الجزء ${chunkIdx + 1} من ${chunks.length}` : 'جارٍ تجهيز الدرس...'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!currentChunk) return;
                if (isSpeaking) {
                  stopTutorAudio();
                  setShowAllWords(true);
                } else {
                  speakChunkText(
                    showSimpleMode ? currentChunk.simpleFallback : currentChunk.spokenText,
                    currentChunk.checkQuestion
                  );
                }
              }}
              className="w-12 h-12 rounded-full bg-[#F0D58B] text-[#05231B] flex items-center justify-center cursor-pointer shrink-0 active:scale-95"
              aria-label={isSpeaking ? 'إيقاف مؤقت' : 'تشغيل الشرح'}
            >
              {isSpeaking ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current -mr-0.5" />}
            </button>
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {loadingTutor ? (
              <div className="py-10 text-center space-y-2">
                <Loader2 className="w-7 h-7 animate-spin text-[#F0D58B] mx-auto" />
                <p className="text-sm">جارٍ تجهيز شرح المعلم ليبدأ فورًا...</p>
              </div>
            ) : (
              <>
                {advanceNotice && (
                  <div className="rounded-xl p-3 bg-[#F0D58B] text-[#05231B] text-xs sm:text-sm font-bold text-center shadow">
                    {advanceNotice}
                  </div>
                )}

                {/* Word-by-word Live Teacher Speech Bubble */}
                <div className="rounded-2xl bg-[#FBF8EF] text-[#172822] p-5 text-base sm:text-xl leading-10 border border-[#C5A059]/40 shadow-inner">
                  {showSimpleMode && (
                    <p className="text-xs font-bold text-[#8A6721] mb-2">
                      {loadingDeep
                        ? 'جارٍ تحضير شرح أبسط وأوضح خطوة بخطوة...'
                        : `توضيح أعمق لموضع النطق (محاولة ${explainLevel}):`}
                    </p>
                  )}
                  <p className="flex flex-wrap gap-x-1.5 gap-y-1">
                    {displayedWords.map((w, i) => {
                      const activeW = isSpeaking && i === activeWordIdx;
                      const revealed = showAllWords || i <= activeWordIdx || !isSpeaking;
                      return (
                        <span
                          key={i}
                          className={`inline-block transition-all duration-300 ease-out ${
                            activeW
                              ? 'opacity-100 text-[#064E3B] font-bold'
                              : revealed
                              ? 'opacity-100 text-[#172822]'
                              : 'opacity-0'
                          }`}
                        >
                          {w}
                        </span>
                      );
                    })}
                  </p>
                </div>

                {/* Quranic Verse Spotlight with Golden Circle Around the Exact Target Word */}
                <div className="rounded-2xl bg-[#073629] border border-[#C5A059]/50 p-4 sm:p-5 text-center space-y-3">
                  <div className="flex items-center justify-between text-xs text-[#E8CA7E]">
                    <span className="flex items-center gap-1.5 font-semibold">
                      <BookOpen className="w-3.5 h-3.5" />
                      الآية التطبيقية ({activeExample.ref})
                    </span>
                    {active.examples.length > 1 && (
                      <div className="flex items-center gap-1">
                        {active.examples.map((ex, i) => (
                          <button
                            key={ex.ref}
                            type="button"
                            onClick={() => setActiveExampleIdx(i)}
                            className={`px-2 py-0.5 rounded text-[11px] cursor-pointer ${
                              i === activeExampleIdx
                                ? 'bg-[#F0D58B] text-[#05231B] font-bold'
                                : 'bg-white/10 text-white/80'
                            }`}
                          >
                            مثال {i + 1}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <p className="font-quran text-2xl sm:text-3xl leading-[2.4] bg-[#FBF8EF] text-[#172822] dark:bg-[#0F231C] dark:text-[#F5DE9E] rounded-2xl px-4 py-4 border border-[#C5A059]/40">
                    {renderHighlightedAyah(activeExample.ayah, activeExample.highlightTarget)}
                  </p>

                  <p className="text-xs sm:text-sm text-[#F5DE9E] font-medium">
                    موضع الدائرة الذهبية: {activeExample.highlightHint || activeExample.rulePoint}
                  </p>
                  <button
                    type="button"
                    onClick={() => speakChunkText(`${activeExample.ayah}. ركز في كلمة ${activeExample.highlightTarget}. ${activeExample.rulePoint}`)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-[#F0D58B] cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>اقرأ الآية وموضع الحكم بالتفصيل</span>
                  </button>
                </div>

                {/* Checkpoint: "فاهم ولا نكمل؟" -> "مش فاهم" / "كمّل" */}
                {currentChunk && (
                  <div
                    className={`rounded-2xl p-4 border space-y-3 transition-all ${
                      showCheck ? 'bg-[#C5A059]/22 border-[#F0D58B]' : 'bg-white/8 border-white/15'
                    }`}
                  >
                    <p className="text-sm sm:text-base font-display font-bold text-[#F5DE9E]">
                      {currentChunk.checkQuestion}
                    </p>

                    <div className="flex flex-wrap gap-2.5">
                      <button
                        type="button"
                        disabled={loadingDeep}
                        onClick={() => handleNeedMoreHelp(active, currentChunk, activeExample)}
                        className="flex-1 min-w-[145px] min-h-[46px] px-4 rounded-xl bg-amber-500/20 hover:bg-amber-500/35 border border-[#F0D58B]/60 text-[#F5DE9E] text-sm font-bold cursor-pointer disabled:opacity-60"
                      >
                        {loadingDeep
                          ? 'جارٍ التبسيط...'
                          : explainLevel > 0
                          ? `مش فاهم لسه — وضّح أكتر (${explainLevel + 1})`
                          : 'مش فاهم — وضّحها خطوة بخطوة'}
                      </button>

                      {!isLastChunk ? (
                        <button
                          type="button"
                          onClick={() => {
                            const nextIdx = chunkIdx + 1;
                            setChunkIdx(nextIdx);
                            setShowSimpleMode(false);
                            setExplainLevel(0);
                            setDeepText('');
                            speakChunkText(chunks[nextIdx].spokenText, chunks[nextIdx].checkQuestion);
                          }}
                          className="flex-1 min-w-[140px] min-h-[46px] px-5 rounded-xl bg-gradient-to-l from-[#F2D583] to-[#C5A059] text-[#05231B] text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow"
                        >
                          <span>كمّل</span>
                          <ArrowLeft className="w-4 h-4" />
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleCompleteAndNext(active.id)}
                          className={`flex-1 min-w-[165px] min-h-[46px] px-5 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                            isDone
                              ? 'bg-emerald-600 text-white'
                              : 'bg-gradient-to-l from-[#F2D583] to-[#C5A059] text-[#05231B]'
                          }`}
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          <span>تم — الدرس التالي تلقائيًا</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="تعليم التجويد اليومي"
        subtitle={`تقدمك: ${doneIds.length} من ${TAJWEED_LESSONS.length} دروس · معلم ناطق كلمةً بكلمة`}
        onBack={onBack}
      />

      {/* Daily Lesson Reminder Scheduler */}
      <div className="rounded-2xl p-4 sm:p-5 bg-gradient-to-l from-[#04281E] to-[#064E3B] border border-[#C5A059]/45 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm font-display font-bold text-[#F0D58B] flex items-center gap-2">
            <Bell className="w-4 h-4" />
            <span>موعد درس التجويد اليومي</span>
          </p>
          <p className="text-xs text-white/80">
            اختر وقتًا ثابتًا كل يوم ليصلك إشعار بسيط وتبدأ درسًا قصيرًا مع المعلم التفاعلي.
          </p>
          {reminderStatus && <p className="text-[11px] text-[#F5DE9E]">{reminderStatus}</p>}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5 bg-white/10 rounded-xl px-3 py-2 border border-[#DFC389]/35">
            <Clock className="w-4 h-4 text-[#F0D58B]" />
            <input
              type="time"
              value={settings.tajweedReminderTime || '18:00'}
              onChange={(e) => onUpdateSettings({ tajweedReminderTime: e.target.value })}
              className="bg-transparent text-sm font-semibold tabular-nums focus:outline-none text-white"
            />
          </div>
          <button
            type="button"
            onClick={handleToggleReminder}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              settings.tajweedReminderEnabled
                ? 'bg-[#F0D58B] text-[#05231B]'
                : 'bg-white/15 border border-white/25 text-white hover:bg-white/25'
            }`}
          >
            {settings.tajweedReminderEnabled ? 'التنبيه مفعّل ✓' : 'تفعيل التنبيه'}
          </button>
        </div>
      </div>

      {/* Quick Start Today's Lesson Card */}
      <button
        type="button"
        onClick={() => startLesson(nextLesson)}
        className="w-full p-5 rounded-2xl bg-[#F6F0E1] dark:bg-[#142A21] border-2 border-[#C5A059]/60 text-right flex items-center justify-between gap-4 hover:border-[#064E3B] cursor-pointer"
      >
        <div className="space-y-1">
          <span className="text-xs font-bold text-[#8A6721] dark:text-[#F0D58B] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            درس اليوم المقترح
          </span>
          <h2 className="text-lg font-display font-bold text-[#064E3B] dark:text-white">
            {nextLesson.title}
          </h2>
          <p className="text-xs text-[#4A5E56] dark:text-[#A3B6AE]">{nextLesson.summary}</p>
        </div>
        <span className="px-4 py-2.5 rounded-xl bg-[#064E3B] text-[#F0D58B] text-xs font-bold shrink-0">
          ابدأ الآن
        </span>
      </button>

      {/* All Lessons Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {TAJWEED_LESSONS.map((lesson) => {
          const done = doneIds.includes(lesson.id);
          return (
            <button
              key={lesson.id}
              type="button"
              onClick={() => startLesson(lesson)}
              className="p-5 rounded-2xl bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 text-right hover:border-[#064E3B]/40 cursor-pointer space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs text-[#8A6721] dark:text-[#DFC389]">
                <span>{lesson.level}</span>
                {done && <span className="text-emerald-700 dark:text-emerald-400 font-semibold">مكتمل ✓</span>}
              </div>
              <h2 className="text-lg font-display font-bold">{lesson.title}</h2>
              <p className="text-xs sm:text-sm text-[#4A5E56] dark:text-[#A3B6AE] leading-6">{lesson.summary}</p>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Quran Memorization + Tarteel/Tajweed Judging Panel View
function normalizeArabic(s: string): string {
  return s
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\u0600-\u06FF\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

interface JudgingResult {
  memorizationScore: number;
  tarteelScore: number;
  tajweedScore: number;
  finalScore: number;
  strengths: string[];
  improvements: string[];
  summaryNote: string;
  honestyDisclaimer: string;
}

export function MemorizeView({
  settings,
  onBack,
}: {
  settings?: UserSettings;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<'memorize' | 'judge'>('memorize');
  const [selectedId, setSelectedId] = useState(MEMORIZE_PASSAGES[0].id);
  const [typed, setTyped] = useState('');
  const [hideVerse, setHideVerse] = useState(true);
  const [result, setResult] = useState<Array<{ word: string; ok: boolean }> | null>(null);
  const [stats, setStats] = useState(() => storage.getMemorizeStats());

  // Judging panel state
  const [judgeMode, setJudgeMode] = useState<'tarteel' | 'tajweed' | 'both'>('both');
  const [judgeResult, setJudgeResult] = useState<JudgingResult | null>(null);
  const [judging, setJudging] = useState(false);

  // Voice recording for real transcription via Gemini 3.5 Transcribe
  const [recording, setRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [audioLevels, setAudioLevels] = useState<number[]>(() => Array(14).fill(12));
  const [transcribing, setTranscribing] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const meterCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number | null>(null);
  const recTimerRef = useRef<number | null>(null);
  const speechRecRef = useRef<{ stop?: () => void; abort?: () => void } | null>(null);
  const speechFinalRef = useRef<string>('');
  const speechInterimRef = useRef<string>('');

  const stopSpeechRec = useCallback(() => {
    try {
      speechRecRef.current?.stop?.();
    } catch {
      try {
        speechRecRef.current?.abort?.();
      } catch {
        // ignore
      }
    }
    speechRecRef.current = null;
  }, []);

  const stopMeter = useCallback(() => {
    if (meterRafRef.current !== null) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = null;
    }
    if (recTimerRef.current !== null) {
      window.clearInterval(recTimerRef.current);
      recTimerRef.current = null;
    }
    if (meterCtxRef.current) {
      meterCtxRef.current.close().catch(() => {});
      meterCtxRef.current = null;
    }
    setAudioLevels(Array(14).fill(12));
  }, []);

  useEffect(() => {
    return () => {
      stopSpeechRec();
      stopMeter();
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [stopMeter, stopSpeechRec]);

  const startMeter = (stream: MediaStream) => {
    stopMeter();
    setRecordingSec(0);
    recTimerRef.current = window.setInterval(() => setRecordingSec((s) => s + 1), 1000);
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      meterCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        const bars = Array.from({ length: 14 }, (_, i) => {
          const val = data[i % data.length] || 0;
          return Math.max(12, Math.min(100, Math.round((val / 255) * 100)));
        });
        setAudioLevels(bars);
        meterRafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // ignore if AudioContext unavailable
    }
  };

  const passage = MEMORIZE_PASSAGES.find((p) => p.id === selectedId) || MEMORIZE_PASSAGES[0];

  const buildLocalJudgeResult = (transcriptText: string): JudgingResult => {
    const expectedNorm = normalizeArabic(passage.text).split(' ').filter(Boolean);
    const userNorm = normalizeArabic(transcriptText).split(' ').filter(Boolean);
    let matches = 0;
    const missed: string[] = [];
    const expectedOrig = passage.text.split(' ');
    expectedNorm.forEach((w, idx) => {
      if (userNorm[idx] === w || userNorm.includes(w)) {
        matches += 1;
      } else if (missed.length < 3 && expectedOrig[idx]) {
        missed.push(expectedOrig[idx]);
      }
    });
    const ratio = expectedNorm.length ? Math.round((matches / expectedNorm.length) * 100) : 0;
    const memScore = Math.max(0, Math.min(100, ratio));
    const tarteelEst = Math.max(0, Math.min(100, Math.round(memScore * 0.92)));
    const tajweedEst = Math.max(0, Math.min(100, Math.round(memScore * 0.85)));
    return {
      memorizationScore: memScore,
      tarteelScore: tarteelEst,
      tajweedScore: tajweedEst,
      finalScore: Math.round((memScore + tarteelEst + tajweedEst) / 3),
      strengths: [
        memScore >= 80 ? 'حفظ متقن وتطابق قوي مع نص الآيات.' : 'بداية طيبة ومحاولتك للمراجعة مأجورة بإذن الله.',
        'تم حفظ ومقارنة كلماتك داخل التطبيق بدقة.',
      ],
      improvements: missed.length
        ? [`راجع هذه الكلمات بدقة: ${missed.join(' ، ')}`, 'أعد التلاوة بهدوء وتأكد من مخارج الحروف والمدود.']
        : ['حافظ على المراجعة اليومية واستمع لقارئ متقن لتثبيت التجويد.'],
      summaryNote:
        memScore >= 85
          ? 'ما شاء الله! تقييم ممتاز جدًا لحفظك، واصل المراجعة.'
          : 'أحسنت المحاولة! ركّز على الكلمات المحددة وأعد التسميع مرة أخرى.',
      honestyDisclaimer:
        'تم الحساب محليًا لأن خادم الذكاء الاصطناعي غير متاح حاليًا؛ التقييم تقريبي ولا يغني عن العرض على شيخ مجاز.',
    };
  };

  const checkText = (inputText: string) => {
    const expectedWords = passage.text.split(' ');
    const expectedNorm = normalizeArabic(passage.text).split(' ');
    const userNorm = normalizeArabic(inputText).split(' ').filter(Boolean);

    const comparison = expectedWords.map((word, idx) => ({
      word,
      ok: expectedNorm[idx] === userNorm[idx],
    }));
    setResult(comparison);
    const allOk = comparison.every((c) => c.ok);
    const nextStats = {
      ...stats,
      checked: stats.checked + 1,
      perfect: allOk ? stats.perfect + 1 : stats.perfect,
    };
    setStats(nextStats);
    storage.saveMemorizeStats(nextStats);
  };

  const runJudge = async (transcriptText: string) => {
    if (!transcriptText.trim()) return;
    setJudging(true);
    setJudgeResult(null);
    setVoiceError('');
    try {
      const res = await fetch(apiUrl('/api/memorize/judge'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          passageTitle: passage.title,
          expectedText: passage.text,
          transcript: transcriptText,
          mode: judgeMode,
          userProfile: settings
            ? { name: settings.name, age: settings.age, gender: settings.gender }
            : undefined,
        }),
      });
      const json = await safeParseJson<JudgingResult & { error?: string }>(res);
      if (!res.ok) throw new Error(json.error || 'تعذر تقييم التلاوة حاليًا.');
      setJudgeResult(json);
    } catch {
      setJudgeResult(buildLocalJudgeResult(transcriptText));
      setVoiceError('تم التقييم محليًا داخل التطبيق بدون الحاجة لخادم خارجي.');
    } finally {
      setJudging(false);
    }
  };

  const pickSupportedMimeType = (): string | undefined => {
    if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return undefined;
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    return candidates.find((m) => MediaRecorder.isTypeSupported(m));
  };

  const formatRecTime = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  const startOnDeviceSpeechRec = () => {
    speechFinalRef.current = '';
    speechInterimRef.current = '';
    setLiveTranscript('');
    try {
      const win = window as unknown as {
        SpeechRecognition?: new () => any;
        webkitSpeechRecognition?: new () => any;
      };
      const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
      if (!SpeechRec) return false;
      const rec = new SpeechRec();
      rec.lang = 'ar-EG';
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (event: any) => {
        let finalStr = '';
        let interimStr = '';
        for (let i = 0; i < event.results.length; i++) {
          const item = event.results[i];
          const text = item?.[0]?.transcript || '';
          if (item.isFinal) finalStr += ` ${text}`;
          else interimStr += ` ${text}`;
        }
        speechFinalRef.current = finalStr.trim();
        speechInterimRef.current = interimStr.trim();
        setLiveTranscript(`${finalStr} ${interimStr}`.replace(/\s+/g, ' ').trim());
      };
      rec.onerror = () => {
        // Ignore silently — MediaRecorder/manual input still handles fallback
      };
      rec.start();
      speechRecRef.current = rec;
      return true;
    } catch {
      return false;
    }
  };

  const toggleRecording = async (forJudge: boolean) => {
    setVoiceError('');
    if (recording && recorderRef.current) {
      stopSpeechRec();
      stopMeter();
      try {
        recorderRef.current.stop();
      } catch {
        // ignore
      }
      setRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('الميكروفون غير مدعوم في هذا المتصفح، يمكنك كتابة التلاوة يدويًا للتحقق.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickSupportedMimeType();
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stopSpeechRec();
        stopMeter();
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const localTranscript = `${speechFinalRef.current} ${speechInterimRef.current}`
          .replace(/\s+/g, ' ')
          .trim();

        const finalizeWithLocal = (note?: string) => {
          if (localTranscript) {
            setTyped(localTranscript);
            setTranscribing(false);
            checkText(localTranscript);
            if (forJudge) {
              setJudgeResult(buildLocalJudgeResult(localTranscript));
              setVoiceError(
                'تم التعرف على تلاوتك وتقييمها محليًا على الجهاز بدون الحاجة لخادم خارجي.'
              );
            } else {
              setVoiceError(
                note || 'تم تفريغ تلاوتك محليًا على الجهاز ومقارنتها بالنص القرآني فورًا.'
              );
            }
          } else {
            setTranscribing(false);
            setVoiceError(
              'لم نتمكن من التقاط نص واضح من الصوت على هذا الجهاز. يمكنك كتابة الآيات في المربع أعلاه للتقييم الفوري الدقيق.'
            );
          }
        };

        const blob = new Blob(chunksRef.current, { type: rec.mimeType || mimeType || 'audio/webm' });
        if (blob.size < 400) {
          finalizeWithLocal();
          return;
        }
        if (!navigator.onLine) {
          finalizeWithLocal('أنت بدون إنترنت — تم تقييم ما التقطه الميكروفون محليًا على جهازك.');
          return;
        }

        setTranscribing(true);
        const reader = new FileReader();
        reader.onloadend = async () => {
          try {
            const base64 = String(reader.result || '').split(',')[1];
            const res = await fetch(apiUrl('/api/audio/transcribe-memorization'), {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioBase64: base64, mimeType: blob.type }),
            });
            const json = await safeParseJson<{ transcript?: string; error?: string }>(res);
            if (!res.ok) throw new Error(json.error || 'HTTP_FALLBACK');
            const tr = (json.transcript || '').trim() || localTranscript;
            setTyped(tr);
            setTranscribing(false);
            if (tr) {
              checkText(tr);
              if (forJudge) await runJudge(tr);
            } else {
              setVoiceError('لم يُتعرف على كلام واضح، جرّب الاقتراب من الميكروفون وإعادة القراءة.');
            }
          } catch {
            finalizeWithLocal();
          }
        };
        reader.readAsDataURL(blob);
      };
      recorderRef.current = rec;
      rec.start(250);
      setRecording(true);
      startMeter(stream);
      startOnDeviceSpeechRec();
    } catch {
      stopSpeechRec();
      stopMeter();
      setVoiceError('يرجى السماح بصلاحية الميكروفون للتطبيق من إعدادات الهاتف، أو كتابة التلاوة للتحقق.');
    }
  };

  return (
    <div className="space-y-5 pb-10 max-w-3xl mx-auto">
      <PageHeader
        title="اختبار الحفظ ولجنة التحكيم"
        subtitle={`مرات المراجعة: ${stats.checked} · إتقان تام: ${stats.perfect}`}
        onBack={onBack}
      />

      {/* Two Clear Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#064E3B]/10 dark:bg-white/10 w-fit">
        <button
          type="button"
          onClick={() => setTab('memorize')}
          className={`px-4 py-2 rounded-lg text-xs sm:text-sm cursor-pointer flex items-center gap-1.5 ${
            tab === 'memorize'
              ? 'bg-[#064E3B] text-[#F0D58B] font-bold shadow-sm'
              : ''
          }`}
        >
          <HelpCircle className="w-4 h-4" />
          <span>اختبار الحفظ</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('judge')}
          className={`px-4 py-2 rounded-lg text-xs sm:text-sm cursor-pointer flex items-center gap-1.5 ${
            tab === 'judge'
              ? 'bg-[#064E3B] text-[#F0D58B] font-bold shadow-sm'
              : ''
          }`}
        >
          <Award className="w-4 h-4" />
          <span>لجنة التحكيم (ترتيل وتجويد)</span>
        </button>
      </div>

      <div className="rounded-2xl p-5 sm:p-6 bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <select
            value={selectedId}
            onChange={(e) => {
              setSelectedId(e.target.value);
              setTyped('');
              setResult(null);
              setJudgeResult(null);
            }}
            className="rounded-xl border border-[#064E3B]/20 dark:border-white/20 bg-transparent px-4 py-2 text-sm font-medium"
          >
            {MEMORIZE_PASSAGES.map((p) => (
              <option key={p.id} value={p.id} className="bg-white dark:bg-[#0F231C]">
                {p.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setHideVerse((v) => !v)}
            className="px-3 py-1.5 rounded-lg border border-[#064E3B]/20 dark:border-white/20 text-xs cursor-pointer"
          >
            {hideVerse ? 'إظهار السورة للمراجعة' : 'إخفاء السورة للاختبار'}
          </button>
        </div>

        {/* Judging Mode Selector (ONLY on Tab 2) */}
        {tab === 'judge' && (
          <div className="space-y-2 p-3.5 rounded-xl bg-[#F6F0E1] dark:bg-[#172A22] border border-[#C5A059]/35">
            <p className="text-xs font-bold text-[#064E3B] dark:text-[#F0D58B]">
              اختر نوع التقييم الذي تريده من لجنة التحكيم:
            </p>
            <div className="flex flex-wrap gap-2">
              {([
                { id: 'tarteel', label: 'ترتيل فقط' },
                { id: 'tajweed', label: 'تجويد فقط' },
                { id: 'both', label: 'ترتيل وتجويد معًا' },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setJudgeMode(m.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer border transition-colors ${
                    judgeMode === m.id
                      ? 'bg-[#064E3B] text-[#F0D58B] border-[#064E3B]'
                      : 'bg-white dark:bg-[#0F231C] border-[#064E3B]/20 dark:border-white/15'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {!hideVerse && (
          <p className="font-quran text-2xl leading-loose text-center p-4 rounded-xl bg-[#F6F0E1] text-[#1F1A11]">
            {passage.text}
          </p>
        )}

        <textarea
          rows={3}
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={
            tab === 'judge'
              ? 'اضغط زر التسجيل بالأسفل واقرأ السورة، وسيظهر التفريغ والتقييم بالنسب المئوية فورًا...'
              : 'اكتب ما تحفظه من السورة هنا أو استخدم التسجيل الصوتي...'
          }
          className="w-full rounded-xl border border-[#064E3B]/20 dark:border-white/20 bg-transparent p-4 text-base font-display leading-9 focus:outline-none focus:ring-2 focus:ring-[#064E3B]/35"
        />

        {/* Unmistakable Live Recording Indicator with Real Mic Level Bars & Elapsed Timer */}
        {recording && (
          <div className="rounded-2xl p-4 bg-red-600 text-white border-2 border-red-300 shadow-lg space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-4 w-4 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-80" />
                  <span className="relative inline-flex rounded-full h-4 w-4 bg-white" />
                </span>
                <div>
                  <p className="text-sm sm:text-base font-display font-bold">
                    جارٍ التسجيل الآن... اقرأ بصوت واضح
                  </p>
                  <p className="text-[11px] text-white/90">
                    الميكروفون يعمل ويلتقط صوتك مباشرةً
                  </p>
                </div>
              </div>
              <span className="px-3 py-1 rounded-xl bg-black/25 text-base font-bold tabular-nums shrink-0" dir="ltr">
                {formatRecTime(recordingSec)}
              </span>
            </div>

            {/* Live Microphone Audio Waveform */}
            <div className="h-12 rounded-xl bg-black/20 px-3 flex items-center justify-center gap-1.5" aria-hidden="true">
              {audioLevels.map((lvl, idx) => (
                <span
                  key={idx}
                  className="w-1.5 rounded-full bg-white transition-all duration-75"
                  style={{ height: `${Math.max(18, lvl)}%` }}
                />
              ))}
            </div>
            {liveTranscript && (
              <p className="text-xs leading-6 bg-black/25 rounded-xl px-3 py-2 text-white/95 font-display">
                {liveTranscript}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => toggleRecording(tab === 'judge')}
            disabled={transcribing || judging}
            className={`min-h-[48px] px-5 rounded-xl font-bold text-sm flex items-center gap-2 cursor-pointer transition-all shadow-sm ${
              recording
                ? 'bg-red-600 text-white ring-4 ring-red-500/30 animate-pulse'
                : 'bg-[#064E3B] text-[#F0D58B]'
            }`}
          >
            {transcribing || judging ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : recording ? (
              <Square className="w-4 h-4 fill-current" />
            ) : (
              <Mic className="w-4 h-4" />
            )}
            <span>
              {transcribing
                ? 'جارٍ تفريغ تلاوتك...'
                : judging
                ? 'جارٍ التحكيم وحساب النسب...'
                : recording
                ? `إيقاف التسجيل وإنهاء (${formatRecTime(recordingSec)})`
                : tab === 'judge'
                ? 'سجّل تلاوتك للتحكيم'
                : 'اقرأ صوتيًا (بدء التسجيل)'}
            </span>
          </button>

          {tab === 'memorize' ? (
            <button
              type="button"
              onClick={() => checkText(typed)}
              disabled={!typed.trim()}
              className="min-h-[46px] px-5 rounded-xl border border-[#064E3B]/25 dark:border-white/25 text-sm font-medium cursor-pointer disabled:opacity-50"
            >
              تحقق من الحفظ
            </button>
          ) : (
            <button
              type="button"
              onClick={() => runJudge(typed)}
              disabled={!typed.trim() || judging}
              className="min-h-[46px] px-5 rounded-xl border border-[#C5A059] text-[#8A6721] dark:text-[#DFC389] text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              تقييم النص المكتوب
            </button>
          )}
        </div>

        {voiceError && <p className="text-xs text-amber-700 dark:text-amber-400">{voiceError}</p>}

        {/* Judging Panel Percentage Results */}
        {tab === 'judge' && judgeResult && (
          <div className="rounded-2xl p-5 bg-gradient-to-br from-[#04281E] via-[#064333] to-[#04281E] border border-[#C5A059]/45 text-white space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-3">
              <div>
                <p className="text-xs text-[#DFC389]">نتيجة لجنة التحكيم التعليمية</p>
                <h3 className="text-lg font-display font-bold">{passage.title}</h3>
              </div>
              <div className="px-4 py-2 rounded-2xl bg-[#F0D58B] text-[#05231B] text-center">
                <span className="block text-[10px] font-bold">الدرجة النهائية</span>
                <span className="text-2xl font-bold tabular-nums">{judgeResult.finalScore}%</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { label: 'الحفظ والدقة', val: judgeResult.memorizationScore },
                { label: 'الترتيل', val: judgeResult.tarteelScore },
                { label: 'التجويد (تقديري)', val: judgeResult.tajweedScore },
              ].map((metric) => (
                <div key={metric.label} className="rounded-xl bg-black/25 border border-[#C5A059]/25 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-white/85">{metric.label}</span>
                    <span className="font-bold text-[#F0D58B] tabular-nums">{metric.val}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-l from-[#F2D583] to-[#C5A059] transition-all duration-500"
                      style={{ width: `${Math.max(0, Math.min(100, metric.val))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <p className="text-sm leading-7 text-white/95">{judgeResult.summaryNote}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs leading-6">
              <div className="rounded-xl bg-emerald-950/60 border border-emerald-400/30 p-3.5 space-y-1">
                <p className="font-bold text-emerald-300">نقاط القوة:</p>
                <ul className="list-disc list-inside space-y-0.5">
                  {judgeResult.strengths?.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
              <div className="rounded-xl bg-amber-950/50 border border-[#C5A059]/35 p-3.5 space-y-1">
                <p className="font-bold text-[#F0D58B]">لتحسين التلاوة:</p>
                <ul className="list-disc list-inside space-y-0.5">
                  {judgeResult.improvements?.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              </div>
            </div>

            <p className="text-[11px] text-white/70 border-t border-white/10 pt-2.5 flex items-center gap-1.5">
              <RotateCcw className="w-3.5 h-3.5 text-[#DFC389] shrink-0" />
              <span>{judgeResult.honestyDisclaimer}</span>
            </p>
          </div>
        )}

        {/* Word-by-word comparison */}
        {result && (
          <div className="p-4 rounded-xl bg-[#F7F6F2] dark:bg-[#0B1B15] space-y-3">
            <p className="text-xs font-semibold">
              نتيجة المقارنة كلمةً بكلمة (الأخضر مطابق، والأحمر يحتاج مراجعة):
            </p>
            <p className="font-quran text-2xl leading-loose flex flex-wrap gap-x-2 gap-y-1">
              {result.map((item, i) => (
                <span
                  key={i}
                  className={
                    item.ok
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400 underline decoration-wavy'
                  }
                >
                  {item.word}
                </span>
              ))}
            </p>
            <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
              تنويه أمانة: التقييم الصوتي والكتابي أداة مساعدة تقريبية ولا يُغني عن عرض حفظك وتصحيح التجويد على شيخ مجاز متقن.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
