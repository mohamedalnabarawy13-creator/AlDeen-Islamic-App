import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { prefetchSpeech, speakInstant, splitArabicWords, stopSpeech } from '../services/fastSpeech';
import { UserSettings } from '../types/app';

export interface StorySegment {
  partTitle: string;
  narration: string;
  checkQuestion: string;
}

export interface NarratedStoryPayload {
  title: string;
  categoryLabel: string;
  source: string;
  lesson: string;
  ending?: string;
  segments: StorySegment[];
}

interface StoryNarratorViewProps {
  settings: UserSettings;
  query?: string;
  situationText?: string;
  existingStory?: {
    title: string;
    categoryLabel: string;
    content: string[];
    lesson: string;
    source: string;
  };
  onClose: () => void;
}

export function StoryNarratorView({
  settings,
  query,
  situationText,
  existingStory,
  onClose,
}: StoryNarratorViewProps) {
  const [story, setStory] = useState<NarratedStoryPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [segIndex, setSegIndex] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [activeWordIdx, setActiveWordIdx] = useState(-1);
  const [showAllWords, setShowAllWords] = useState(false);
  const [showCheckpoint, setShowCheckpoint] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [voiceMuted, setVoiceMuted] = useState(false);

  const stopFnRef = useRef<(() => void) | null>(null);
  const runIdRef = useRef(0);

  const userName = settings.name?.trim();
  const isFemale = settings.gender === 'female';

  const stopAudio = useCallback(() => {
    runIdRef.current += 1;
    stopFnRef.current?.();
    stopFnRef.current = null;
    stopSpeech();
    setIsSpeaking(false);
  }, []);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, [stopAudio]);

  const currentSeg = story?.segments[segIndex];
  const isLast = story ? segIndex >= story.segments.length - 1 : false;

  const currentWords = useMemo(() => {
    if (!currentSeg) return [];
    return splitArabicWords(currentSeg.narration);
  }, [currentSeg]);

  const playSegment = useCallback(
    (index: number, payload: NarratedStoryPayload, muteOverride?: boolean) => {
      stopAudio();
      const seg = payload.segments[index];
      if (!seg) return;

      const myRun = ++runIdRef.current;
      const muted = muteOverride ?? voiceMuted;
      const words = splitArabicWords(seg.narration);

      setShowCheckpoint(false);
      setActiveWordIdx(0);
      setShowAllWords(false);

      if (muted) {
        // Still reveal words smoothly one by one even when muted
        setIsSpeaking(true);
        let idx = 0;
        const stepMs = Math.max(150, Math.round(250 / playbackRate));
        const timer = window.setInterval(() => {
          if (myRun !== runIdRef.current) {
            window.clearInterval(timer);
            return;
          }
          idx += 1;
          if (idx < words.length) {
            setActiveWordIdx(idx);
          } else {
            window.clearInterval(timer);
            setIsSpeaking(false);
            setShowAllWords(true);
            setShowCheckpoint(true);
          }
        }, stepMs);
        stopFnRef.current = () => window.clearInterval(timer);
        return;
      }

      // Prefetch next segment's natural Gemini WAV silently in the background!
      const nextSeg = payload.segments[index + 1];
      if (!muted && nextSeg) {
        prefetchSpeech(`${nextSeg.narration}. ${nextSeg.checkQuestion}`);
      }

      const fullSpeech = `${seg.narration}. ${seg.checkQuestion}`;
      stopFnRef.current = speakInstant(fullSpeech, {
        rate: playbackRate,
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
          setShowCheckpoint(true);
        },
        onError: () => {
          if (myRun !== runIdRef.current) return;
          setAudioLoading(false);
          setIsSpeaking(false);
          setShowAllWords(true);
          setShowCheckpoint(true);
        },
      });
    },
    [playbackRate, stopAudio, voiceMuted]
  );

  // Load segmented story (either from user situation OR existing/searched story)
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    const run = async () => {
      try {
        const isSituation = Boolean(situationText && situationText.trim());
        const endpoint = isSituation ? '/api/stories/from-situation' : '/api/stories/narrate';
        const body = isSituation
          ? {
              situation: situationText?.trim(),
              userProfile: {
                name: settings.name,
                age: settings.age,
                gender: settings.gender,
              },
            }
          : {
              query,
              storyTitle: existingStory?.title,
              storyContent: existingStory?.content.join('\n'),
              storyLesson: existingStory?.lesson,
              storySource: existingStory?.source,
              userProfile: {
                name: settings.name,
                age: settings.age,
                gender: settings.gender,
              },
            };

        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'تعذر تجهيز القصة الصوتية.');
        if (cancelled) return;
        setStory(data);
        setSegIndex(0);
        setLoading(false);
        // Auto-start speaking instantly (<150ms) with live word-by-word reveal!
        playSegment(0, data);
      } catch (e) {
        if (cancelled) return;
        if (existingStory) {
          const fallbackPayload: NarratedStoryPayload = {
            title: existingStory.title,
            categoryLabel: existingStory.categoryLabel,
            source: existingStory.source,
            lesson: existingStory.lesson,
            ending: 'النهاية',
            segments: existingStory.content.map((p, i) => ({
              partTitle: `الجزء ${i + 1}`,
              narration: p,
              checkQuestion: userName
                ? isFemale
                  ? `فاهمة لغاية دلوقتي يا ${userName}؟ لو تحبي نكمل اضغطي نكمل.`
                  : `فاهم لغاية دلوقتي يا ${userName}؟ لو تحب نكمل اضغط نكمل.`
                : 'فاهم لغاية دلوقتي؟ لو تحب نكمل اضغط نكمل.',
            })),
          };
          setStory(fallbackPayload);
          setSegIndex(0);
          setLoading(false);
          playSegment(0, fallbackPayload);
          return;
        }
        setError(e instanceof Error ? e.message : 'تعذر تحميل القصة حاليًا.');
        setLoading(false);
      }
    };

    run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleTogglePlayPause = () => {
    if (!story) return;
    if (isSpeaking) {
      stopAudio();
      setShowAllWords(true);
      return;
    }
    playSegment(segIndex, story);
  };

  const handleToggleMute = () => {
    const next = !voiceMuted;
    setVoiceMuted(next);
    if (story && isSpeaking) {
      playSegment(segIndex, story, next);
    }
  };

  const handleContinue = () => {
    if (!story) return;
    const nextIdx = segIndex + 1;
    if (nextIdx < story.segments.length) {
      setSegIndex(nextIdx);
      playSegment(nextIdx, story);
    }
  };

  const handleRestart = () => {
    if (!story) return;
    setSegIndex(0);
    playSegment(0, story);
  };

  const progressPct = story ? Math.round(((segIndex + 1) / story.segments.length) * 100) : 0;

  return (
    <div className="space-y-4 pb-10 max-w-3xl mx-auto">
      {/* Studio Emerald & Gold Header */}
      <div className="ornate-emerald-card rounded-3xl overflow-hidden text-white islamic-geo-bg">
        <div className="px-5 py-4 flex items-center justify-between gap-3 border-b border-[#C5A059]/25">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-full bg-[#C5A059]/20 border border-[#E8CA7E]/60 flex items-center justify-center shrink-0">
              <Mic className="w-5 h-5 text-[#F0D58B]" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] text-[#E8CA7E] font-medium truncate">
                {situationText ? 'قصة مستلهمة من موقفك اليوم' : 'راوي القصص الصوتي الفوري'}
                {story ? ` · ${story.categoryLabel}` : ''}
              </p>
              <h2 className="text-base sm:text-lg font-display font-bold truncate">
                {story?.title || existingStory?.title || query || 'جارٍ تحضير القصة...'}
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={voiceMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
              title={voiceMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
              className="min-h-[40px] min-w-[40px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              {voiceMuted ? <VolumeX className="w-4 h-4 text-amber-200" /> : <Volume2 className="w-4 h-4 text-[#F0D58B]" />}
            </button>
            <button
              type="button"
              onClick={() => {
                stopAudio();
                onClose();
              }}
              aria-label="إغلاق الراوي الصوتي"
              className="min-h-[40px] min-w-[40px] rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="py-16 px-6 text-center space-y-3">
            <Loader2 className="w-8 h-8 animate-spin text-[#F0D58B] mx-auto" />
            <p className="text-sm font-medium">
              {situationText
                ? `جارٍ تأليف قصة هادئة من موقفك اليوم${userName ? ` يا ${userName}` : ''}...`
                : `جارٍ تحضير القصة لتُقرأ فورًا كلمةً بكلمة${userName ? ` يا ${userName}` : ''}...`}
            </p>
          </div>
        )}

        {/* Error State */}
        {!loading && error && (
          <div className="py-12 px-6 text-center space-y-4">
            <p className="text-sm text-amber-200">{error}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl bg-[#C5A059] text-[#05231B] text-sm font-bold cursor-pointer"
            >
              العودة للقصص
            </button>
          </div>
        )}

        {/* Active Instant Voice Narration Studio */}
        {!loading && story && currentSeg && (
          <div className="p-5 sm:p-6 space-y-5">
            {/* Progress Row */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#DFC389]">
                <span className="font-semibold flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  {currentSeg.partTitle}
                </span>
                <span className="tabular-nums">
                  الجزء {segIndex + 1} من {story.segments.length}
                </span>
              </div>
              <div className="h-2 rounded-full bg-black/35 overflow-hidden border border-[#C5A059]/25">
                <div
                  className="h-full bg-gradient-to-l from-[#F2D583] to-[#C5A059] transition-all duration-500 rounded-full"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Instant Playback Wave Visualizer */}
            <div className="rounded-2xl bg-black/25 border border-[#C5A059]/25 px-4 py-3.5 flex items-center gap-4">
              <button
                type="button"
                onClick={handleTogglePlayPause}
                aria-label={isSpeaking ? 'إيقاف مؤقت' : 'تشغيل'}
                className="w-13 h-13 rounded-full bg-gradient-to-b from-[#F2D583] to-[#C5A059] text-[#05231B] flex items-center justify-center shadow-lg cursor-pointer shrink-0 active:scale-95 transition-transform"
              >
                {isSpeaking ? (
                  <Pause className="w-6 h-6 fill-current" />
                ) : (
                  <Play className="w-6 h-6 fill-current -mr-0.5" />
                )}
              </button>

              <div className="flex-1 min-w-0 space-y-1.5">
                <div className="flex items-center gap-1 h-6" aria-hidden="true">
                  {[10, 20, 14, 24, 16, 22, 12, 24, 18, 22, 12, 22, 15, 20, 14, 19].map((h, i) => (
                    <span
                      key={i}
                      className={`flex-1 max-w-[6px] rounded-full transition-all duration-200 ${
                        isSpeaking && !voiceMuted
                          ? 'bg-[#F0D58B] animate-pulse'
                          : 'bg-[#C5A059]/40'
                      }`}
                      style={{
                        height: isSpeaking ? `${h}px` : `${Math.max(4, Math.round(h * 0.35))}px`,
                        animationDelay: `${(i % 6) * 90}ms`,
                      }}
                    />
                  ))}
                </div>
                <div className="flex items-center justify-between text-[11px] text-white/80">
                  <span className="truncate">
                    {voiceMuted
                      ? 'وضع القراءة الصامتة كلمةً بكلمة'
                      : audioLoading
                      ? 'جارٍ تجهيز الصوت الطبيعي الدافئ...'
                      : isSpeaking
                      ? 'تُقرأ الآن بصوت طبيعي كلمةً بكلمة...'
                      : 'جاهز لإعادة الاستماع أو المتابعة'}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {[0.85, 1, 1.2].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setPlaybackRate(rate)}
                        className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums cursor-pointer ${
                          playbackRate === rate
                            ? 'bg-[#F0D58B] text-[#05231B] font-bold'
                            : 'bg-white/10 text-white/80'
                        }`}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Live Word-by-Word Reveal & Highlight */}
            <div className="rounded-2xl bg-[#FBF8EF] text-[#172822] p-5 sm:p-6 leading-[2.2] font-display text-lg sm:text-2xl border border-[#C5A059]/45 shadow-inner min-h-[120px]">
              <p className="flex flex-wrap gap-x-1.5 gap-y-1">
                {currentWords.map((word, idx) => {
                  const isCurrent = isSpeaking && idx === activeWordIdx;
                  const isRevealed = showAllWords || idx <= activeWordIdx || !isSpeaking;
                  return (
                    <span
                      key={idx}
                      className={`inline-block rounded-md px-0.5 transition-all duration-150 ${
                        isCurrent
                          ? 'bg-[#064E3B] text-[#F5DE9E] font-bold scale-[1.03] px-1.5 shadow-sm'
                          : isRevealed
                          ? 'opacity-100 text-[#172822]'
                          : 'opacity-20 text-[#5B6F67]'
                      }`}
                    >
                      {word}
                    </span>
                  );
                })}
              </p>

              {/* Show "النهاية" stamp cleanly at the end of the final part */}
              {isLast && (showCheckpoint || showAllWords) && (
                <div className="mt-4 pt-3 border-t border-[#C5A059]/35 flex items-center justify-center gap-2 text-[#064E3B]">
                  <CheckCircle2 className="w-5 h-5 text-[#8A6721]" />
                  <span className="font-display font-bold text-xl">
                    {story.ending || 'النهاية'}
                  </span>
                </div>
              )}
            </div>

            {/* Interactive Understanding Check & "نكمل" Button */}
            <div
              className={`rounded-2xl p-4 sm:p-5 border transition-all space-y-3.5 ${
                showCheckpoint
                  ? 'bg-[#C5A059]/22 border-[#F0D58B]'
                  : 'bg-white/8 border-white/15'
              }`}
            >
              {!isLast && (
                <p className="text-sm sm:text-base font-display font-bold text-[#F5DE9E] leading-7">
                  {currentSeg.checkQuestion.replace(/[*#_`]/g, '')}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-2.5">
                {!isLast ? (
                  <button
                    type="button"
                    onClick={handleContinue}
                    className="flex-1 min-w-[160px] min-h-[48px] px-6 rounded-xl bg-gradient-to-l from-[#F2D583] to-[#C5A059] text-[#05231B] font-bold text-base flex items-center justify-center gap-2 shadow-md cursor-pointer hover:brightness-105 active:scale-[0.98] transition-all"
                  >
                    <span>نكمل</span>
                    <ArrowLeft className="w-5 h-5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleRestart}
                    className="flex-1 min-w-[160px] min-h-[48px] px-6 rounded-xl bg-gradient-to-l from-[#F2D583] to-[#C5A059] text-[#05231B] font-bold text-base flex items-center justify-center gap-2 shadow-md cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>إعادة القصة</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => playSegment(segIndex, story)}
                  className="min-h-[48px] px-4 rounded-xl border border-[#DFC389]/50 text-[#F5DE9E] text-sm font-medium flex items-center gap-1.5 hover:bg-white/10 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>أعد الجزء</span>
                </button>
              </div>
            </div>

            {/* Final Lesson on Last Segment */}
            {isLast && story.lesson && (
              <div className="rounded-2xl p-4 bg-[#073629] border border-[#C5A059]/40 text-sm leading-7">
                <p className="text-xs font-bold text-[#F0D58B] mb-1">الدرس المستفاد:</p>
                <p className="text-white/95">{story.lesson.replace(/[*#_`]/g, '')}</p>
              </div>
            )}

            {/* Source Note */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/75 pt-1 border-t border-white/10">
              <span className="flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#DFC389]" />
                {story.source}
              </span>
              <button
                type="button"
                onClick={() => {
                  stopAudio();
                  onClose();
                }}
                className="text-[#F0D58B] underline cursor-pointer"
              >
                اختيار قصة أخرى
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
