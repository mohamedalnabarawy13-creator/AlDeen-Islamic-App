import React, { useEffect, useRef, useState } from 'react';
import {
  Copy,
  History,
  Loader2,
  Plus,
  Send,
  Share2,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { speakInstant, splitArabicWords, stopSpeech } from '../services/fastSpeech';
import { storage } from '../services/storage';
import { ChatMessage, ChatSession, UserSettings } from '../types/app';
import { PageHeader } from './CommonUI';

type ReplyStyle = 'simple' | 'detailed';
type DialectMode = 'auto' | 'egyptian' | 'fusha';

// Strips any stray markdown symbols and renders clean Arabic text with semantic color highlighting only
function stripMarkdownSymbols(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/[*#_`]/g, '');
}

function renderColoredInline(line: string): React.ReactNode[] {
  // Match Quran ﴿...﴾, Hadith «...», and sources [...]
  const regex = /(﴿[^﴾]+﴾|«[^»]+»|\[[^\]]+\])/g;
  const parts = line.split(regex);
  return parts.map((part, idx) => {
    if (!part) return null;
    if (part.startsWith('﴿') && part.endsWith('﴾')) {
      return (
        <span
          key={idx}
          className="font-quran text-[1.15em] leading-[2.3] text-[#066047] dark:text-[#7CE5BC]"
        >
          {part}
        </span>
      );
    }
    if (part.startsWith('«') && part.endsWith('»')) {
      return (
        <span
          key={idx}
          className="font-medium text-[#8C6518] dark:text-[#F2D583]"
        >
          {part}
        </span>
      );
    }
    if (part.startsWith('[') && part.endsWith(']')) {
      return (
        <span
          key={idx}
          className="text-[0.9em] text-[#2F6F62] dark:text-[#86C7B7]"
        >
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedSheikhText({ text }: { text: string }) {
  const cleaned = stripMarkdownSymbols(text);
  const lines = cleaned.split('\n');

  return (
    <div className="space-y-1.5 leading-8 text-[15px]">
      {lines.map((rawLine, i) => {
        const line = rawLine.trim();
        if (!line) {
          return <div key={i} className="h-1.5" />;
        }

        // Heading line: short Arabic phrase ending with colon
        if (line.endsWith(':') && line.length <= 58 && !line.includes('﴿')) {
          return (
            <p
              key={i}
              className="font-display font-bold text-base text-[#064E3B] dark:text-[#F0D58B] pt-1.5"
            >
              {line}
            </p>
          );
        }

        // Numbered point (e.g., "1. ...")
        const numMatch = line.match(/^(\d+[.)]\s*)(.+)$/);
        if (numMatch) {
          return (
            <p key={i} className="flex items-start gap-2">
              <span className="font-bold tabular-nums text-[#8C6518] dark:text-[#F0D58B] shrink-0">
                {numMatch[1]}
              </span>
              <span className="flex-1">{renderColoredInline(numMatch[2])}</span>
            </p>
          );
        }

        return <p key={i}>{renderColoredInline(line)}</p>;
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
  const [style, setStyle] = useState<ReplyStyle>('simple');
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

  const activeSession = sessions.find((s) => s.id === activeId) || null;
  const messages: ChatMessage[] = activeSession?.messages || [];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading, messages[messages.length - 1]?.content]);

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
    setActiveId(null);
    setError('');
    setShowHistory(false);
  };

  const deleteSession = (id: string) => {
    if (activeId === id) stopStreaming();
    const next = sessions.filter((s) => s.id !== id);
    persistSessions(next);
    if (activeId === id) setActiveId(next[0]?.id || null);
  };

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || loading) return;

    setError('');
    if (!navigator.onLine) {
      setError('قسم «اسأل الشيخ» يحتاج اتصالًا بالإنترنت لطرح أسئلة جديدة. المحادثات المحفوظة تبقى متاحة للقراءة.');
      return;
    }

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

    try {
      const res = await fetch('/api/sheikh/chat', {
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
        const errData = await res.json().catch(() => ({ error: 'تعذر الحصول على رد الآن.' }));
        throw new Error(errData.error || 'تعذر الحصول على رد الآن.');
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
        const data = await res.json();
        accumulated = data.reply || '';
      }

      const finalText = accumulated.trim() || 'عذرًا، لم تصل إجابة واضحة. جرّب إعادة السؤال.';
      const finalSession: ChatSession = {
        ...targetSession,
        messages: [
          ...targetSession.messages,
          { ...placeholderBotMsg, content: finalText },
        ],
        updatedAt: new Date().toISOString(),
      };
      persistSessions([finalSession, ...otherSessions]);
      if (autoRead && accumulated.trim()) {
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
        setError(e instanceof Error ? e.message : 'حدث خطأ أثناء الاتصال بالخادم.');
        persistSessions([targetSession, ...otherSessions]);
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
      setStreamingMsgId(null);
    }
  };

  const quickPrompts = [
    'اشرح لي كيفية صلاة الاستخارة خطوة بخطوة',
    'إيه حكم الجمع بين الصلوات للمسافر؟',
    'أشعر بضيق وتشتت عن الصلاة، تنصحني بإيه؟',
    'ما الفرق بين الفرض والركن والواجب؟',
  ];

  const userName = settings.name?.trim();
  const isFemale = settings.gender === 'female';

  return (
    <div className="flex flex-col h-[calc(100vh-145px)] md:h-[calc(100vh-110px)] max-w-4xl mx-auto">
      <PageHeader
        title="اسأل الشيخ"
        subtitle="رد فوري متدفق · بدون رموز مزعجة · بألوان مريحة للقراءة"
        onBack={onBack}
        rightSlot={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="min-h-[40px] px-3 rounded-xl border border-[#064E3B]/20 dark:border-white/20 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <History className="w-4 h-4" />
              <span>السجل ({sessions.length})</span>
            </button>
            <button
              type="button"
              onClick={startNewChat}
              className="min-h-[40px] px-3 rounded-xl bg-[#064E3B] text-white text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>جديدة</span>
            </button>
          </div>
        }
      />

      {/* Saved Conversations Drawer */}
      {showHistory && (
        <div className="mb-3 p-3 rounded-2xl bg-white dark:bg-[#0F231C] border border-[#064E3B]/15 dark:border-white/15 max-h-52 overflow-y-auto space-y-1.5">
          {sessions.length === 0 ? (
            <p className="text-xs text-center text-[#5B6F67] dark:text-[#9CB0A7] py-4">
              لا توجد محادثات محفوظة بعد.
            </p>
          ) : (
            sessions.map((s) => (
              <div key={s.id} className="flex items-center justify-between gap-2 p-2 rounded-xl hover:bg-[#064E3B]/5">
                <button
                  type="button"
                  onClick={() => {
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
      )}

      {/* ONLY 2 Clear Choices: بسيط / بالتفصيل والأدلة + Dialect */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#064E3B]/10 dark:bg-white/10">
          <button
            type="button"
            onClick={() => setStyle('simple')}
            className={`min-h-[36px] px-4 rounded-lg font-semibold cursor-pointer transition-colors ${
              style === 'simple'
                ? 'bg-[#064E3B] text-[#F0D58B] shadow-sm'
                : 'text-[#2C423A] dark:text-[#C5D6CF]'
            }`}
          >
            بسيط
          </button>
          <button
            type="button"
            onClick={() => setStyle('detailed')}
            className={`min-h-[36px] px-4 rounded-lg font-semibold cursor-pointer transition-colors ${
              style === 'detailed'
                ? 'bg-[#064E3B] text-[#F0D58B] shadow-sm'
                : 'text-[#2C423A] dark:text-[#C5D6CF]'
            }`}
          >
            بالتفصيل والأدلة
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleAutoRead}
            className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
              autoRead
                ? 'bg-[#064E3B]/10 border-[#064E3B]/35 text-[#064E3B] dark:bg-[#C5A059]/15 dark:border-[#C5A059]/45 dark:text-[#F0D58B]'
                : 'border-[#064E3B]/20 dark:border-white/20 text-[#5B6F67] dark:text-[#9CB0A7]'
            }`}
          >
            {autoRead ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{autoRead ? 'قراءة تلقائية: مفعّلة' : 'قراءة تلقائية: إيقاف'}</span>
          </button>

          <select
            value={dialect}
            onChange={(e) => setDialect(e.target.value as DialectMode)}
            className="rounded-xl border border-[#064E3B]/20 dark:border-white/20 bg-white dark:bg-[#0F231C] px-3 py-2 text-xs"
          >
            <option value="auto">اللغة: تلقائي</option>
            <option value="egyptian">اللهجة المصرية المهذبة</option>
            <option value="fusha">العربية الفصحى</option>
          </select>
        </div>
      </div>

      {/* Chat Stream */}
      <div className="flex-1 overflow-y-auto rounded-2xl bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 p-4 space-y-4">
        {messages.length === 0 ? (
          <div className="py-8 text-center space-y-5">
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="text-xl font-display font-bold text-[#064E3B] dark:text-[#DFC389]">
                {userName
                  ? `أهلًا بك${isFemale ? '' : ''} يا ${userName}، ${isFemale ? 'تفضلي بطرح سؤالك' : 'تفضل بطرح سؤالك'}`
                  : 'تفضل بطرح سؤالك الديني'}
              </h2>
              <p className="text-xs sm:text-sm text-[#5B6F67] dark:text-[#9CB0A7] leading-6">
                اختر «بسيط» لإجابة سريعة ومختصرة، أو «بالتفصيل والأدلة» للآيات والأحاديث والمصادر بألوان واضحة بدون أي رموز.
              </p>
            </div>
            <div className="flex items-center justify-center gap-4 text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
              <span className="font-semibold text-[#066047] dark:text-[#7CE5BC]">آيات القرآن</span>
              <span className="font-semibold text-[#8C6518] dark:text-[#F2D583]">الأحاديث النبوية</span>
              <span className="font-semibold text-[#2F6F62] dark:text-[#86C7B7]">المصادر</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl mx-auto">
              {quickPrompts.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => sendMessage(qp)}
                  className="p-3 rounded-xl border border-[#064E3B]/15 dark:border-white/15 text-right text-xs sm:text-sm hover:bg-[#064E3B]/5 cursor-pointer"
                >
                  {qp}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => {
            const isStreamingThis = m.id === streamingMsgId;
            return (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-start' : 'items-end'}`}
              >
                <div
                  className={`max-w-[94%] sm:max-w-[85%] rounded-2xl px-4 py-3.5 text-sm ${
                    m.role === 'user'
                      ? 'bg-[#064E3B] text-white leading-7'
                      : 'bg-[#FBF8EF] dark:bg-[#142720] border border-[#C5A059]/25 text-[#132922] dark:text-[#EEF2F0]'
                  }`}
                >
                  {m.role === 'user' ? (
                    m.content
                  ) : m.content ? (
                    <div>
                      {speakingMsgId === m.id ? (
                        <div className="leading-9 text-[15px] flex flex-wrap gap-x-1 gap-y-0.5">
                          {splitArabicWords(stripMarkdownSymbols(m.content)).map((w, wIdx) => (
                            <span
                              key={wIdx}
                              className={`inline-block rounded px-0.5 transition-colors duration-100 ${
                                wIdx === speakingWordIdx
                                  ? 'bg-[#064E3B] text-[#F5DE9E] font-bold px-1'
                                  : wIdx < speakingWordIdx
                                  ? 'opacity-100'
                                  : 'opacity-70'
                              }`}
                            >
                              {w}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <FormattedSheikhText text={m.content} />
                      )}
                      {isStreamingThis && (
                        <span className="inline-block w-2 h-4 bg-[#C5A059] rounded-sm animate-pulse mr-1 align-middle" />
                      )}
                    </div>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                      <span className="w-2 h-2 rounded-full bg-[#C5A059] animate-bounce" />
                      <span className="w-2 h-2 rounded-full bg-[#C5A059] animate-bounce [animation-delay:120ms]" />
                      <span className="w-2 h-2 rounded-full bg-[#C5A059] animate-bounce [animation-delay:240ms]" />
                      <span>يكتب الآن...</span>
                    </span>
                  )}
                </div>
                {m.role === 'assistant' && m.content && !isStreamingThis && (
                  <div className="flex items-center gap-2 mt-1.5">
                    {speakingMsgId === m.id ? (
                      <button
                        type="button"
                        onClick={stopReading}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#064E3B] text-[#F0D58B] px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        <span>إيقاف القراءة</span>
                      </button>
                    ) : audioLoadingMsgId === m.id ? (
                      <button
                        type="button"
                        onClick={stopReading}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#C5A059]/45 px-2.5 py-1.5 text-xs font-medium text-[#064E3B] dark:text-[#DFC389] cursor-pointer"
                      >
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>جارٍ تجهيز الصوت الطبيعي...</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => readReplyAloud(m.id, m.content)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#064E3B]/20 dark:border-white/20 px-2.5 py-1.5 text-xs font-medium text-[#064E3B] dark:text-[#DFC389] hover:bg-[#064E3B]/5 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>استماع بصوت طبيعي</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigator.clipboard?.writeText(stripMarkdownSymbols(m.content))}
                      className="p-1.5 rounded-lg border border-[#064E3B]/15 dark:border-white/15 cursor-pointer"
                      aria-label="نسخ الإجابة"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (navigator.share) {
                          navigator.share({ text: stripMarkdownSymbols(m.content) }).catch(() => {});
                        }
                      }}
                      className="p-1.5 rounded-lg border border-[#064E3B]/15 dark:border-white/15 cursor-pointer"
                      aria-label="مشاركة"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}

        {error && <p className="text-xs text-amber-700 dark:text-amber-400 text-center">{error}</p>}
        <div ref={bottomRef} />
      </div>

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage();
        }}
        className="mt-3 flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            userName
              ? `اكتب سؤالك هنا يا ${userName}...`
              : 'اكتب سؤالك هنا أو اسأل سؤال متابعة...'
          }
          className="flex-1 rounded-xl border border-[#064E3B]/20 dark:border-white/20 bg-white dark:bg-[#0F231C] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#064E3B]/35"
        />
        {loading ? (
          <button
            type="button"
            onClick={stopStreaming}
            aria-label="إيقاف الرد"
            className="min-w-[48px] px-4 rounded-xl bg-red-600 text-white flex items-center justify-center hover:bg-red-700 cursor-pointer"
          >
            <Square className="w-4 h-4 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={!input.trim()}
            aria-label="إرسال"
            className="min-w-[48px] px-4 rounded-xl bg-[#064E3B] text-white flex items-center justify-center hover:bg-[#043326] disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-5 h-5" />
          </button>
        )}
      </form>
      <p className="text-[11px] text-center text-[#5B6F67] dark:text-[#9CB0A7] mt-1.5">
        تنويه: الإجابات مساعدة علمية بالذكاء الاصطناعي؛ في مسائل الفتوى الشخصية الدقيقة يُراجع أهل العلم ودار الإفتاء.
      </p>
    </div>
  );
}
