import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  History,
  Loader2,
  Plus,
  Send,
  Share2,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiUrl, safeParseJson } from '../services/api';
import { speakInstant, stopSpeech } from '../services/fastSpeech';
import { answerQuestionLocally } from '../services/offlineIslamicQa';
import { storage } from '../services/storage';
import { ChatMessage, ChatSession, UserSettings } from '../types/app';

type ReplyStyle = 'simple' | 'detailed';
type DialectMode = 'auto' | 'egyptian' | 'fusha';

// Strips any stray markdown symbols for pure clean Arabic display & speech
function stripMarkdownSymbols(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/[*#_`]/g, '');
}

type SectionTheme = {
  box: string;
  heading: string;
  body: string;
  activeWord: string;
};

function getSectionTheme(heading: string | null): SectionTheme {
  const h = heading || '';
  if (h.includes('الإجابة') || h.includes('الجواب') || h.includes('الحكم')) {
    return {
      box: 'rounded-2xl bg-[#065F46]/8 dark:bg-[#065F46]/20 px-4 py-3 border-r-[3px] border-[#065F46] dark:border-[#34D399]',
      heading: 'text-[#065F46] dark:text-[#6EE7B7]',
      body: 'text-[#0B2D24] dark:text-[#E6F8F1]',
      activeWord: 'text-[#044E3A] dark:text-[#A7F3D0] underline decoration-[#10B981]/60 decoration-2 underline-offset-4',
    };
  }
  if (h.includes('التفسير') || h.includes('الشرح') || h.includes('التوضيح') || h.includes('خطوات')) {
    return {
      box: 'rounded-2xl bg-[#1E40AF]/7 dark:bg-[#1E3A8A]/22 px-4 py-3 border-r-[3px] border-[#2563EB] dark:border-[#60A5FA]',
      heading: 'text-[#1E40AF] dark:text-[#93C5FD]',
      body: 'text-[#172554] dark:text-[#E0ECFF]',
      activeWord: 'text-[#1D4ED8] dark:text-[#BFDBFE] underline decoration-[#3B82F6]/60 decoration-2 underline-offset-4',
    };
  }
  if (h.includes('قرآن') || h.includes('الآية') || h.includes('الدليل من القرآن') || h.includes('الأدلة')) {
    return {
      box: 'rounded-2xl bg-[#047857]/8 dark:bg-[#064E3B]/30 px-4 py-3 border-r-[3px] border-[#059669] dark:border-[#34D399]',
      heading: 'text-[#047857] dark:text-[#6EE7B7]',
      body: 'text-[#064E3B] dark:text-[#D1FAE5]',
      activeWord: 'text-[#065F46] dark:text-[#A7F3D0] underline decoration-[#059669]/65 decoration-2 underline-offset-4',
    };
  }
  if (h.includes('حديث') || h.includes('الأحاديث') || h.includes('السنة') || h.includes('النبوي')) {
    return {
      box: 'rounded-2xl bg-[#B45309]/9 dark:bg-[#92400E]/22 px-4 py-3 border-r-[3px] border-[#D97706] dark:border-[#FBBF24]',
      heading: 'text-[#92400E] dark:text-[#FCD34D]',
      body: 'text-[#451A03] dark:text-[#FEF3C7]',
      activeWord: 'text-[#B45309] dark:text-[#FDE68A] underline decoration-[#D97706]/65 decoration-2 underline-offset-4',
    };
  }
  if (h.includes('دعاء') || h.includes('الدعاء') || h.includes('الأدعية')) {
    return {
      box: 'rounded-2xl bg-[#0F766E]/9 dark:bg-[#115E59]/25 px-4 py-3 border-r-[3px] border-[#0D9488] dark:border-[#2DD4BF]',
      heading: 'text-[#0F766E] dark:text-[#5EEAD4]',
      body: 'text-[#134E4A] dark:text-[#CCFBF1]',
      activeWord: 'text-[#0D9488] dark:text-[#99F6E4] underline decoration-[#14B8A6]/65 decoration-2 underline-offset-4',
    };
  }
  if (h.includes('أذكار') || h.includes('الأذكار') || h.includes('ذكر') || h.includes('الذكر')) {
    return {
      box: 'rounded-2xl bg-[#86194E]/8 dark:bg-[#86194E]/22 px-4 py-3 border-r-[3px] border-[#A21C5E] dark:border-[#E879A9]',
      heading: 'text-[#86194E] dark:text-[#F0ABCA]',
      body: 'text-[#4A112C] dark:text-[#FCE7F3]',
      activeWord: 'text-[#9D174D] dark:text-[#FBCFE8] underline decoration-[#DB2777]/60 decoration-2 underline-offset-4',
    };
  }
  if (h.includes('الخلاصة') || h.includes('الخلاصه') || h.includes('النصيحة')) {
    return {
      box: 'rounded-2xl bg-[#C5A059]/14 dark:bg-[#C5A059]/18 px-4 py-3 border-r-[3px] border-[#B89040] dark:border-[#F0D58B]',
      heading: 'text-[#7C5A13] dark:text-[#F5DE9E]',
      body: 'text-[#2D220A] dark:text-[#FAF1D6]',
      activeWord: 'text-[#8A6721] dark:text-[#FEF3C7] underline decoration-[#C5A059]/70 decoration-2 underline-offset-4',
    };
  }
  return {
    box: 'space-y-1.5',
    heading: 'text-[#064E3B] dark:text-[#F0D58B]',
    body: 'text-[#132922] dark:text-[#EEF2F0]',
    activeWord: 'text-[#065F46] dark:text-[#F5DE9E] underline decoration-[#C5A059]/65 decoration-2 underline-offset-4',
  };
}

interface ParsedSection {
  heading: string | null;
  body: string[];
}

function parseArabicSections(text: string): ParsedSection[] {
  const cleaned = stripMarkdownSymbols(text);
  const lines = cleaned.split('\n');
  const sections: ParsedSection[] = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.endsWith(':') && line.length <= 52 && !line.includes('﴿') && !line.includes('«')) {
      sections.push({ heading: line, body: [] });
    } else {
      if (sections.length === 0) sections.push({ heading: null, body: [] });
      sections[sections.length - 1].body.push(line);
    }
  }
  return sections;
}

type InlineKind = 'plain' | 'quran' | 'hadith' | 'source';

function tokenizeColoredWords(text: string): Array<{ word: string; kind: InlineKind }> {
  const regex = /(﴿[^﴾]+﴾|«[^»]+»|\[[^\]]+\])/g;
  const parts = text.split(regex);
  const result: Array<{ word: string; kind: InlineKind }> = [];
  for (const part of parts) {
    if (!part) continue;
    let kind: InlineKind = 'plain';
    if (part.startsWith('﴿') && part.endsWith('﴾')) kind = 'quran';
    else if (part.startsWith('«') && part.endsWith('»')) kind = 'hadith';
    else if (part.startsWith('[') && part.endsWith(']')) kind = 'source';

    const words = part.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    for (const w of words) {
      if (/^[.,،؛:!?؟]+$/.test(w) && result.length > 0) {
        result[result.length - 1].word += w;
      } else {
        result.push({ word: w, kind });
      }
    }
  }
  return result;
}

/**
 * Renders structured color-coded Islamic Sheikh replies where every single word
 * preserves its exact semantic color (Answer / Explanation / Quran / Hadith / Dua / Azkar / Summary)
 * AND synchronizes word-by-word reveal smoothly with live voice playback!
 */
function SyncedColoredSheikhText({
  text,
  isSpeaking,
  activeWordIdx,
}: {
  text: string;
  isSpeaking: boolean;
  activeWordIdx: number;
}) {
  const sections = useMemo(() => parseArabicSections(text), [text]);
  let globalCursor = 0;

  const getWordRevealClass = (idx: number, baseClass: string, activeClass: string) => {
    if (!isSpeaking) return baseClass;
    if (idx === activeWordIdx) {
      return `opacity-100 font-bold ${activeClass}`;
    }
    if (idx < activeWordIdx) {
      return `opacity-100 ${baseClass}`;
    }
    return `opacity-0 ${baseClass}`;
  };

  const inlineColorClass = (kind: InlineKind, fallback: string) => {
    if (kind === 'quran') return 'font-quran text-[1.16em] leading-[2.25] text-[#047857] dark:text-[#6EE7B7]';
    if (kind === 'hadith') return 'font-medium text-[#92400E] dark:text-[#FCD34D]';
    if (kind === 'source') return 'text-[0.86em] text-[#2F6F62] dark:text-[#86C7B7]';
    return fallback;
  };

  return (
    <div className="space-y-3 text-[15.5px] leading-8">
      {sections.map((sec, sIdx) => {
        const theme = getSectionTheme(sec.heading);
        const headingWords = sec.heading ? sec.heading.split(/\s+/).filter(Boolean) : [];
        const sectionStartIdx = globalCursor;
        const hideEmptyBox = isSpeaking && activeWordIdx < sectionStartIdx;

        return (
          <div
            key={sIdx}
            className={`${theme.box} space-y-1.5 transition-opacity duration-300 ${
              hideEmptyBox ? 'opacity-0 pointer-events-none select-none' : 'opacity-100'
            }`}
          >
            {sec.heading && (
              <p className="font-display font-bold text-base flex flex-wrap gap-x-1">
                {headingWords.map((w, i) => {
                  const idx = globalCursor++;
                  return (
                    <span
                      key={i}
                      className={`inline-block transition-opacity duration-200 ease-out ${getWordRevealClass(
                        idx,
                        theme.heading,
                        theme.activeWord
                      )}`}
                    >
                      {w}
                    </span>
                  );
                })}
              </p>
            )}

            {sec.body.map((line, lIdx) => {
              const tokens = tokenizeColoredWords(line);
              return (
                <p key={lIdx} className="leading-[2.05]">
                  {tokens.map((tok, tIdx) => {
                    const idx = globalCursor++;
                    const cClass = inlineColorClass(tok.kind, theme.body);
                    return (
                      <React.Fragment key={tIdx}>
                        <span
                          data-active-word={isSpeaking && idx === activeWordIdx ? 'true' : undefined}
                          className={`inline transition-opacity duration-200 ease-out ${getWordRevealClass(
                            idx,
                            cClass,
                            theme.activeWord
                          )}`}
                        >
                          {tok.word}
                        </span>{' '}
                      </React.Fragment>
                    );
                  })}
                </p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

export function SheikhChatView({
  settings,
  onUpdateSettings,
  onBack,
}: {
  settings: UserSettings;
  onUpdateSettings?: (patch: Partial<UserSettings>) => void;
  onBack?: () => void;
}) {
  const [sessions, setSessions] = useState<ChatSession[]>(() => storage.getChatSessions());
  const [activeId, setActiveId] = useState<string | null>(() => sessions[0]?.id || null);
  const [input, setInput] = useState('');
  const [style, setStyle] = useState<ReplyStyle>('detailed');
  const [dialect, setDialect] = useState<DialectMode>('auto');
  const [autoRead, setAutoRead] = useState<boolean>(settings.autoReadAloud ?? true);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [audioLoadingMsgId, setAudioLoadingMsgId] = useState<string | null>(null);
  const [speakingWordIdx, setSpeakingWordIdx] = useState<number>(-1);
  const [loading, setLoading] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [showHistory, setShowHistory] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stopSpeakRef = useRef<(() => void) | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeSession = sessions.find((s) => s.id === activeId) || null;
  const messages: ChatMessage[] = activeSession?.messages || [];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading, messages[messages.length - 1]?.content]);

  // Gently keep the actively spoken word visible inside the viewport
  useEffect(() => {
    if (!speakingMsgId || speakingWordIdx < 0) return;
    const el = document.querySelector('[data-active-word="true"]');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [speakingMsgId, speakingWordIdx]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopSpeakRef.current?.();
      stopSpeech();
    };
  }, []);

  const stopReading = () => {
    stopSpeakRef.current?.();
    stopSpeakRef.current = null;
    stopSpeech();
    setSpeakingMsgId(null);
    setAudioLoadingMsgId(null);
    setSpeakingWordIdx(-1);
  };

  const readReplyAloud = (msgId: string, rawText: string) => {
    stopReading();
    const cleaned = stripMarkdownSymbols(rawText);
    if (!cleaned) return;
    setAudioLoadingMsgId(msgId);
    setSpeakingWordIdx(0);
    stopSpeakRef.current = speakInstant(cleaned, {
      rate: 1.0,
      voice: 'Charon',
      onLoading: (l) => {
        setAudioLoadingMsgId(l ? msgId : null);
      },
      onStart: () => {
        setAudioLoadingMsgId(null);
        setSpeakingMsgId(msgId);
        setSpeakingWordIdx(0);
      },
      onWordIndex: (idx) => {
        setSpeakingWordIdx(idx);
      },
      onEnd: () => {
        setAudioLoadingMsgId(null);
        setSpeakingMsgId(null);
        setSpeakingWordIdx(-1);
        stopSpeakRef.current = null;
      },
      onError: () => {
        setAudioLoadingMsgId(null);
        setSpeakingMsgId(null);
        setSpeakingWordIdx(-1);
        stopSpeakRef.current = null;
      },
    });
  };

  const toggleAutoRead = () => {
    const next = !autoRead;
    setAutoRead(next);
    onUpdateSettings?.({ autoReadAloud: next });
    if (!next) stopReading();
  };

  const persistSessions = (next: ChatSession[]) => {
    setSessions(next);
    storage.saveChatSessions(next);
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
    setStreamingMsgId(null);
  };

  const startNewChat = () => {
    stopStreaming();
    stopReading();
    setActiveId(null);
    setError('');
    setShowHistory(false);
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const deleteSession = (id: string) => {
    if (activeId === id) {
      stopStreaming();
      stopReading();
    }
    const next = sessions.filter((s) => s.id !== id);
    persistSessions(next);
    if (activeId === id) setActiveId(next[0]?.id || null);
  };

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || loading) return;

    stopReading();
    setError('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    };

    const botMsgId = `a-${Date.now() + 1}`;
    const placeholderBotMsg: ChatMessage = {
      id: botMsgId,
      role: 'assistant',
      content: '',
      timestamp: new Date().toISOString(),
    };

    let targetSession: ChatSession;
    let baseSessions: ChatSession[];

    if (activeSession) {
      targetSession = {
        ...activeSession,
        messages: [...activeSession.messages, userMsg],
        updatedAt: new Date().toISOString(),
      };
      baseSessions = [targetSession, ...sessions.filter((s) => s.id !== activeSession.id)];
    } else {
      targetSession = {
        id: `chat-${Date.now()}`,
        title: content.slice(0, 42),
        messages: [userMsg],
        updatedAt: new Date().toISOString(),
      };
      baseSessions = [targetSession, ...sessions];
      setActiveId(targetSession.id);
    }

    const sessionWithPlaceholder: ChatSession = {
      ...targetSession,
      messages: [...targetSession.messages, placeholderBotMsg],
      updatedAt: new Date().toISOString(),
    };
    const otherSessions = baseSessions.filter((s) => s.id !== targetSession.id);
    persistSessions([sessionWithPlaceholder, ...otherSessions]);

    setInput('');
    setLoading(true);
    setStreamingMsgId(botMsgId);

    const controller = new AbortController();
    abortRef.current = controller;

    let accumulated = '';

    const deliverLocalAnswer = async () => {
      const localText = await answerQuestionLocally(content, {
        name: settings.name,
        gender: settings.gender,
      });
      const localSession: ChatSession = {
        ...targetSession,
        messages: [
          ...targetSession.messages,
          { ...placeholderBotMsg, content: localText },
        ],
        updatedAt: new Date().toISOString(),
      };
      persistSessions([localSession, ...otherSessions]);
      if (autoRead && localText.trim()) {
        readReplyAloud(botMsgId, localText);
      }
    };

    try {
      if (!navigator.onLine) {
        await deliverLocalAnswer();
        return;
      }

      const res = await fetch(apiUrl('/api/sheikh/chat'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: targetSession.messages.map((m) => ({ role: m.role, content: m.content })),
          style,
          dialect,
          userProfile: {
            name: settings.name,
            age: settings.age,
            gender: settings.gender,
          },
        }),
      });

      if (!res.ok) {
        throw new Error(`HTTP_${res.status}`);
      }

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          const events = buffer.split('\n\n');
          buffer = events.pop() || '';

          for (const evt of events) {
            const line = evt.trim();
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;
            let payload: { delta?: string; done?: boolean; error?: string };
            try {
              payload = JSON.parse(jsonStr);
            } catch {
              continue;
            }
            if (payload.error) throw new Error(payload.error);
            if (payload.delta) {
              accumulated += payload.delta;
              const liveSession: ChatSession = {
                ...targetSession,
                messages: [
                  ...targetSession.messages,
                  { ...placeholderBotMsg, content: accumulated },
                ],
                updatedAt: new Date().toISOString(),
              };
              setSessions([liveSession, ...otherSessions]);
            }
          }
        }
      } else {
        const data = await safeParseJson<{ reply?: string }>(res);
        accumulated = data.reply || '';
      }

      if (!accumulated.trim()) {
        await deliverLocalAnswer();
        return;
      }

      const finalText = accumulated.trim();
      const finalSession: ChatSession = {
        ...targetSession,
        messages: [
          ...targetSession.messages,
          { ...placeholderBotMsg, content: finalText },
        ],
        updatedAt: new Date().toISOString(),
      };
      persistSessions([finalSession, ...otherSessions]);
      if (autoRead) {
        readReplyAloud(botMsgId, finalText);
      }
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        if (accumulated.trim()) {
          const stoppedSession: ChatSession = {
            ...targetSession,
            messages: [
              ...targetSession.messages,
              { ...placeholderBotMsg, content: accumulated.trim() },
            ],
            updatedAt: new Date().toISOString(),
          };
          persistSessions([stoppedSession, ...otherSessions]);
        } else {
          persistSessions([targetSession, ...otherSessions]);
        }
      } else {
        await deliverLocalAnswer();
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
      setStreamingMsgId(null);
    }
  };

  const quickPrompts = [
    'اشرح لي كيفية صلاة الاستخارة خطوة بخطوة',
    'ما فضل الصلاة على النبي ﷺ وأفضل أوقاتها؟',
    'أشعر بضيق وتشتت عن الصلاة، تنصحني بإيه؟',
    'إيه حكم الجمع بين الصلوات للمسافر؟',
  ];

  const userName = settings.name?.trim();
  const isFemale = settings.gender === 'female';

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[70] h-[100dvh] w-full flex flex-col bg-[#F9F8F4] dark:bg-[#07130F] text-[#132922] dark:text-[#EEF2F0]"
    >
      {/* Ultra-clean Gemini / ChatGPT Top Bar: ONLY title + crisp X exit button */}
      <header className="shrink-0 pt-safe border-b border-[#064E3B]/10 dark:border-white/10 bg-[#F9F8F4]/95 dark:bg-[#07130F]/95 backdrop-blur-md">
        <div className="h-14 px-4 sm:px-6 max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-full bg-gradient-to-br from-[#064E3B] to-[#0A7A5A] border border-[#C5A059]/60 flex items-center justify-center shadow-sm">
              <Sparkles className="w-4 h-4 text-[#F5DE9E]" />
            </span>
            <h1 className="text-lg font-display font-bold text-[#064E3B] dark:text-[#F5DE9E]">
              اسأل الشيخ
            </h1>
          </div>

          <button
            type="button"
            onClick={() => {
              stopStreaming();
              stopReading();
              onBack?.();
            }}
            aria-label="إغلاق والخروج من اسأل الشيخ"
            className="w-10 h-10 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-white flex items-center justify-center shadow-sm cursor-pointer transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Saved Conversations Popover (opened quietly from bottom subtle menu) */}
      {showHistory && (
        <div className="shrink-0 max-w-3xl w-full mx-auto px-4 pt-2">
          <div className="p-3 rounded-2xl bg-white dark:bg-[#0E211A] border border-[#C5A059]/30 max-h-52 overflow-y-auto space-y-1 shadow-lg">
            <div className="flex items-center justify-between px-2 pb-1.5 border-b border-[#064E3B]/10 dark:border-white/10">
              <span className="text-xs font-bold text-[#064E3B] dark:text-[#F0D58B]">
                المحادثات السابقة ({sessions.length})
              </span>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="p-1 text-xs opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {sessions.length === 0 ? (
              <p className="text-xs text-center text-[#5B6F67] dark:text-[#9CB0A7] py-4">
                لا توجد محادثات محفوظة بعد.
              </p>
            ) : (
              sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between gap-2 px-2 py-2 rounded-xl hover:bg-[#064E3B]/5 dark:hover:bg-white/5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      stopReading();
                      setActiveId(s.id);
                      setShowHistory(false);
                    }}
                    className="text-right text-sm flex-1 truncate cursor-pointer"
                  >
                    {s.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteSession(s.id)}
                    className="p-1.5 text-red-600 cursor-pointer"
                    aria-label="حذف المحادثة"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Full-Screen Scrollable Chat Stream (Gemini / ChatGPT spacious canvas) */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
        <div className="max-w-3xl mx-auto space-y-6">
          {messages.length === 0 ? (
            <div className="min-h-[58dvh] flex flex-col items-center justify-center text-center space-y-6">
              <div className="space-y-2.5 max-w-md">
                <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#064E3B] to-[#0B6D52] border border-[#C5A059]/60 flex items-center justify-center shadow-md">
                  <Sparkles className="w-7 h-7 text-[#F5DE9E]" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#064E3B] dark:text-[#F5DE9E]">
                  {userName
                    ? `أهلًا بك يا ${userName}`
                    : 'السلام عليكم ورحمة الله'}
                </h2>
                <p className="text-sm text-[#5B6F67] dark:text-[#9CB0A7] leading-7">
                  {isFemale
                    ? 'اسألي في أي سؤال ديني، وستصلك الإجابة مرتّبة وملوّنة بالقرآن والحديث والدعاء والأذكار مع صوت طليق متزامن كلمة بكلمة.'
                    : 'اسأل في أي سؤال ديني، وستصلك الإجابة مرتّبة وملوّنة بالقرآن والحديث والدعاء والأذكار مع صوت طليق متزامن كلمة بكلمة.'}
                </p>
              </div>

              {/* Clean Color Legend */}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] font-semibold">
                <span className="text-[#065F46] dark:text-[#6EE7B7]">الإجابة المباشرة</span>
                <span className="text-[#1E40AF] dark:text-[#93C5FD]">التفسير</span>
                <span className="text-[#047857] dark:text-[#6EE7B7]">القرآن</span>
                <span className="text-[#92400E] dark:text-[#FCD34D]">الحديث</span>
                <span className="text-[#0F766E] dark:text-[#5EEAD4]">الدعاء</span>
                <span className="text-[#86194E] dark:text-[#F0ABCA]">الأذكار</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-xl">
                {quickPrompts.map((qp) => (
                  <button
                    key={qp}
                    type="button"
                    onClick={() => sendMessage(qp)}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[#0E211A] border border-[#064E3B]/12 dark:border-white/12 text-right text-xs sm:text-sm hover:border-[#C5A059] transition-colors cursor-pointer"
                  >
                    {qp}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const isStreamingThis = m.id === streamingMsgId;
              const isSpeakingThis = speakingMsgId === m.id;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-start' : 'items-stretch'}`}
                >
                  {m.role === 'user' ? (
                    <div className="max-w-[85%] rounded-3xl rounded-tr-md bg-[#064E3B] text-white px-5 py-3 text-[15px] leading-7 shadow-sm">
                      {m.content}
                    </div>
                  ) : m.content ? (
                    <div className="space-y-2.5">
                      <SyncedColoredSheikhText
                        text={m.content}
                        isSpeaking={isSpeakingThis}
                        activeWordIdx={speakingWordIdx}
                      />
                      {isStreamingThis && (
                        <span className="inline-block w-2 h-4 bg-[#C5A059] rounded-sm animate-pulse align-middle" />
                      )}
                      {!isStreamingThis && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {isSpeakingThis ? (
                            <button
                              type="button"
                              onClick={stopReading}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#064E3B] text-[#F5DE9E] px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                            >
                              <Square className="w-3 h-3 fill-current" />
                              <span>إيقاف الصوت</span>
                            </button>
                          ) : audioLoadingMsgId === m.id ? (
                            <button
                              type="button"
                              onClick={stopReading}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#C5A059]/50 px-3.5 py-1.5 text-xs font-medium text-[#064E3B] dark:text-[#F0D58B] cursor-pointer"
                            >
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>جارٍ تجهيز الصوت الطبيعي...</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => readReplyAloud(m.id, m.content)}
                              className="inline-flex items-center gap-1.5 rounded-full bg-[#064E3B]/8 dark:bg-white/10 hover:bg-[#064E3B]/15 px-3.5 py-1.5 text-xs font-semibold text-[#064E3B] dark:text-[#F0D58B] cursor-pointer"
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>استماع متزامن كلمة بكلمة</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              navigator.clipboard?.writeText(stripMarkdownSymbols(m.content))
                            }
                            className="p-2 rounded-full hover:bg-[#064E3B]/8 dark:hover:bg-white/10 cursor-pointer"
                            aria-label="نسخ الإجابة"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (navigator.share) {
                                navigator
                                  .share({ text: stripMarkdownSymbols(m.content) })
                                  .catch(() => {});
                              }
                            }}
                            className="p-2 rounded-full hover:bg-[#064E3B]/8 dark:hover:bg-white/10 cursor-pointer"
                            aria-label="مشاركة"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-2 text-xs text-[#5B6F67] dark:text-[#9CB0A7] py-2">
                      <span className="w-2 h-2 rounded-full bg-[#C5A059] animate-bounce" />
                      <span className="w-2 h-2 rounded-full bg-[#C5A059] animate-bounce [animation-delay:120ms]" />
                      <span className="w-2 h-2 rounded-full bg-[#C5A059] animate-bounce [animation-delay:240ms]" />
                      <span>يكتب الإجابة...</span>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {error && (
            <p className="text-xs text-amber-700 dark:text-amber-400 text-center py-2">
              {error}
            </p>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Bottom Gemini / ChatGPT-style Composer Bar */}
      <footer className="shrink-0 pb-safe px-3 sm:px-6 pt-2 pb-2 bg-[#F9F8F4]/95 dark:bg-[#07130F]/95 border-t border-[#064E3B]/8 dark:border-white/8">
        <div className="max-w-3xl mx-auto space-y-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2 rounded-full bg-white dark:bg-[#10241D] border border-[#064E3B]/20 dark:border-white/20 px-4 py-1.5 shadow-sm focus-within:ring-2 focus-within:ring-[#C5A059]/60"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="اسأل في أي سؤال ديني..."
              className="flex-1 bg-transparent py-2.5 text-[15px] focus:outline-none placeholder:text-[#6B7E76] dark:placeholder:text-[#8DA39A]"
            />
            {loading ? (
              <button
                type="button"
                onClick={stopStreaming}
                aria-label="إيقاف الرد"
                className="w-10 h-10 rounded-full bg-red-600 text-white flex items-center justify-center hover:bg-red-700 cursor-pointer shrink-0"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                aria-label="إرسال السؤال"
                className="w-10 h-10 rounded-full bg-[#064E3B] text-[#F5DE9E] flex items-center justify-center hover:bg-[#043326] disabled:opacity-40 cursor-pointer shrink-0 transition-opacity"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </form>

          {/* Subtle minimal micro-controls beneath composer (keeps top bar strictly X only!) */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={toggleAutoRead}
                className={`flex items-center gap-1 cursor-pointer ${
                  autoRead ? 'text-[#065F46] dark:text-[#6EE7B7] font-semibold' : ''
                }`}
              >
                {autoRead ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{autoRead ? 'صوت تلقائي' : 'صامت'}</span>
              </button>
              <button
                type="button"
                onClick={() => setStyle((s) => (s === 'simple' ? 'detailed' : 'simple'))}
                className="cursor-pointer hover:text-[#064E3B] dark:hover:text-[#F0D58B]"
              >
                {style === 'detailed' ? 'بالتفصيل والأدلة' : 'مختصر'}
              </button>
              <button
                type="button"
                onClick={() => setDialect((d) => (d === 'egyptian' ? 'fusha' : 'egyptian'))}
                className="cursor-pointer hover:text-[#064E3B] dark:hover:text-[#F0D58B]"
              >
                {dialect === 'fusha' ? 'فصحى' : 'مصري مهذب'}
              </button>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                className="flex items-center gap-1 cursor-pointer hover:text-[#064E3B] dark:hover:text-[#F0D58B]"
              >
                <History className="w-3.5 h-3.5" />
                <span>السجل ({sessions.length})</span>
              </button>
              <button
                type="button"
                onClick={startNewChat}
                className="flex items-center gap-1 cursor-pointer hover:text-[#064E3B] dark:hover:text-[#F0D58B]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>جديدة</span>
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
