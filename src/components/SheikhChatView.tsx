import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Loader2,
  Menu,
  MessageSquarePlus,
  Plus,
  RotateCcw,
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
import {
  playPreloadedAudio,
  preloadSpeechUrl,
  speakInstant,
  SpeechStatus,
  stopSpeech,
  unlockAudioPlayback,
} from '../services/fastSpeech';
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

const RED_KEYWORDS = /^(حرام|محرم|محرّم|لا يجوز|غير جائز|مكروه|تحذير|انتبه|خطر|شرك|كبيرة|باطل|فاحش)[.,،؛:!?؟]*$/;
const GREEN_KEYWORDS = /^(حلال|جائز|مباح|مستحب|سنة|سُنة|صحيح|حسن|متفق|مقبول|مأجور)[.,،؛:!?؟]*$/;
const GOLD_KEYWORDS = /^(واجب|فرض|ركن|الخلاصة|الخلاصه|مهم|تنبيه|ملحوظة|الأهم|أولًا|ثانيًا|ثالثًا)[.,،؛:!?؟:]*$/;

type InlineSegment = {
  text: string;
  kind: 'plain' | 'quran' | 'hadith' | 'source';
};

function parseInlineSegments(paragraph: string): InlineSegment[] {
  const regex = /(﴿[^﴾]+﴾|«[^»]+»|\[[^\]]+\])/g;
  const parts = paragraph.split(regex);
  const out: InlineSegment[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('﴿') && part.endsWith('﴾')) {
      out.push({ text: part, kind: 'quran' });
    } else if (part.startsWith('«') && part.endsWith('»')) {
      out.push({ text: part, kind: 'hadith' });
    } else if (part.startsWith('[') && part.endsWith(']')) {
      out.push({ text: part, kind: 'source' });
    } else {
      out.push({ text: part, kind: 'plain' });
    }
  }
  return out;
}

function renderColoredPlainText(text: string): React.ReactNode {
  // Handle "لا يجوز" as a two-word red highlight cleanly
  const chunks = text.split(/(لا\s+يجوز|غير\s+جائز)/g);
  return chunks.map((chunk, idx) => {
    if (/^(لا\s+يجوز|غير\s+جائز)$/.test(chunk)) {
      return (
        <span key={idx} className="font-bold text-red-600 dark:text-[#F87171]">
          {chunk}
        </span>
      );
    }
    const words = chunk.split(/(\s+)/);
    return (
      <React.Fragment key={idx}>
        {words.map((w, wi) => {
          if (!w || /^\s+$/.test(w)) return w;
          const clean = w.replace(/[()]/g, '');
          if (RED_KEYWORDS.test(clean)) {
            return (
              <span key={wi} className="font-bold text-red-600 dark:text-[#F87171]">
                {w}
              </span>
            );
          }
          if (GREEN_KEYWORDS.test(clean)) {
            return (
              <span key={wi} className="font-bold text-emerald-700 dark:text-[#34D399]">
                {w}
              </span>
            );
          }
          if (GOLD_KEYWORDS.test(clean)) {
            return (
              <span key={wi} className="font-bold text-[#B45309] dark:text-[#F3D992]">
                {w}
              </span>
            );
          }
          return w;
        })}
      </React.Fragment>
    );
  });
}

/**
 * Renders ONE natural cohesive message where regular prose is crisp white (dark) / black (light)
 * and important elements (Quran verses, Hadith, rulings, warnings, sources) are colored cleanly in place.
 * ZERO word-by-word hiding and ZERO active-word underlines.
 */
function NaturalColoredSheikhText({ text }: { text: string }) {
  const paragraphs = useMemo(() => {
    const cleaned = stripMarkdownSymbols(text);
    return cleaned
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean);
  }, [text]);

  return (
    <div className="space-y-3 text-[15.5px] leading-[1.95] text-[#0B1F3A] dark:text-white/95">
      {paragraphs.map((para, pIdx) => {
        const segments = parseInlineSegments(para);
        return (
          <p key={pIdx} className="whitespace-pre-wrap">
            {segments.map((seg, sIdx) => {
              if (seg.kind === 'quran') {
                return (
                  <span
                    key={sIdx}
                    className="font-quran text-[1.15em] leading-[2.2] text-emerald-700 dark:text-[#34D399]"
                  >
                    {seg.text}
                  </span>
                );
              }
              if (seg.kind === 'hadith') {
                return (
                  <span
                    key={sIdx}
                    className="font-medium text-amber-700 dark:text-[#F3D992]"
                  >
                    {seg.text}
                  </span>
                );
              }
              if (seg.kind === 'source') {
                return (
                  <span
                    key={sIdx}
                    className="text-[0.86em] text-[#7A622B] dark:text-[#D5BC7E]/85 mx-0.5"
                  >
                    {seg.text}
                  </span>
                );
              }
              return (
                <React.Fragment key={sIdx}>
                  {renderColoredPlainText(seg.text)}
                </React.Fragment>
              );
            })}
          </p>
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
  const [audioStatusMsg, setAudioStatusMsg] = useState<{ msgId: string; status: SpeechStatus; label: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState('جارٍ تحليل سؤالك...');
  const [error, setError] = useState('');
  const [showDrawer, setShowDrawer] = useState(false);

  const bottomRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const stopSpeakRef = useRef<(() => void) | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const sessionsRef = useRef<ChatSession[]>(sessions);
  sessionsRef.current = sessions;

  const activeSession = sessions.find((s) => s.id === activeId) || null;
  const messages: ChatMessage[] = activeSession?.messages || [];

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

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
    setAudioStatusMsg(null);
  };

  const readReplyAloud = (msgId: string, rawText: string, preloadedUrl?: string | null) => {
    unlockAudioPlayback();
    stopReading();
    const cleaned = stripMarkdownSymbols(rawText);
    if (!cleaned) return;
    const callbacks = {
      rate: 1.0,
      voice: 'Charon' as const,
      onLoading: (l: boolean) => {
        setAudioLoadingMsgId(l ? msgId : null);
      },
      onStatus: (status: SpeechStatus, label?: string) => {
        if (status === 'idle') {
          setAudioStatusMsg((prev) => (prev?.msgId === msgId ? null : prev));
        } else {
          setAudioStatusMsg({ msgId, status, label: label || '' });
        }
      },
      onStart: () => {
        setAudioLoadingMsgId(null);
        setSpeakingMsgId(msgId);
      },
      onEnd: () => {
        setAudioLoadingMsgId(null);
        setSpeakingMsgId(null);
        stopSpeakRef.current = null;
      },
      onError: () => {
        setAudioLoadingMsgId(null);
        setSpeakingMsgId(null);
        setAudioStatusMsg({ msgId, status: 'error', label: 'تعذر تشغيل الصوت — اضغط إعادة المحاولة' });
        stopSpeakRef.current = null;
      },
    };
    if (preloadedUrl) {
      stopSpeakRef.current = playPreloadedAudio(preloadedUrl, cleaned, callbacks);
    } else {
      setAudioLoadingMsgId(msgId);
      setAudioStatusMsg({ msgId, status: 'preparing-text', label: 'جارٍ تجهيز الصوت الطبيعي...' });
      stopSpeakRef.current = speakInstant(cleaned, callbacks);
    }
  };

  const toggleAutoRead = () => {
    const next = !autoRead;
    setAutoRead(next);
    onUpdateSettings?.({ autoReadAloud: next });
    if (!next) stopReading();
  };

  const persistSessions = (next: ChatSession[]) => {
    sessionsRef.current = next;
    setSessions(next);
    storage.saveChatSessions(next);
  };

  const upsertSession = (updated: ChatSession) => {
    const current = sessionsRef.current;
    const next = [updated, ...current.filter((s) => s.id !== updated.id)];
    persistSessions(next);
  };

  const buildLocalTitle = (text: string): string => {
    const cleaned = text.replace(/[^\u0600-\u06FFa-zA-Z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const words = cleaned.split(' ').filter(Boolean).slice(0, 6);
    const out = words.join(' ');
    return out ? (out.length > 44 ? out.slice(0, 44).trim() : out) : 'محادثة جديدة';
  };

  const upgradeSessionTitleAsync = async (sessionId: string, question: string, answer: string) => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    try {
      const res = await fetch(apiUrl('/api/sheikh/title'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, answer }),
      });
      if (!res.ok) return;
      const data = await safeParseJson<{ title?: string }>(res);
      const niceTitle = (data.title || '').trim();
      if (!niceTitle) return;
      const current = sessionsRef.current;
      const exists = current.find((s) => s.id === sessionId);
      if (!exists) return;
      persistSessions(
        current.map((s) => (s.id === sessionId ? { ...s, title: niceTitle } : s))
      );
    } catch {
      // keep clean deterministic local title
    }
  };

  const formatSessionDate = (iso: string): string => {
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return '';
      return d.toLocaleDateString('ar-EG', { month: 'short', day: 'numeric' });
    } catch {
      return '';
    }
  };

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setLoading(false);
  };

  const startNewChat = () => {
    stopStreaming();
    stopReading();
    setActiveId(null);
    setInput('');
    setError('');
    setShowDrawer(false);
    setTimeout(() => inputRef.current?.focus(), 80);
  };

  const deleteSession = (id: string) => {
    if (activeId === id) {
      stopStreaming();
      stopReading();
    }
    const next = sessionsRef.current.filter((s) => s.id !== id);
    persistSessions(next);
    if (activeId === id) setActiveId(next[0]?.id || null);
  };

  const sendMessage = async (textOverride?: string) => {
    const content = (textOverride ?? input).trim();
    if (!content || loading) return;

    // Unlock WebView audio synchronously inside user's send tap before any await
    unlockAudioPlayback();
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
    const isFirstTurn = !activeSession || activeSession.messages.length === 0;

    if (activeSession) {
      targetSession = {
        ...activeSession,
        messages: [...activeSession.messages, userMsg],
        updatedAt: new Date().toISOString(),
      };
    } else {
      targetSession = {
        id: `chat-${Date.now()}`,
        title: buildLocalTitle(content),
        messages: [userMsg],
        updatedAt: new Date().toISOString(),
      };
      setActiveId(targetSession.id);
    }

    const sessionId = targetSession.id;
    const priorMessages = targetSession.messages.slice(0, -1).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    upsertSession(targetSession);

    setInput('');
    setLoading(true);
    setLoadingLabel('جارٍ تحليل سؤالك ومراجعة الأدلة...');

    const controller = new AbortController();
    abortRef.current = controller;

    // Fetch reply text FIRST in full, preload high-quality TTS audio BEFORE showing text,
    // then display text & start voice simultaneously with zero lag!
    const revealWithSyncedVoice = async (rawReply: string) => {
      const finalText = rawReply.trim();
      if (!finalText) {
        upsertSession(targetSession);
        return;
      }

      let preloadedUrl: string | null = null;
      if (autoRead && navigator.onLine) {
        setLoadingLabel('جارٍ تجهيز الصوت الطبيعي...');
        preloadedUrl = await preloadSpeechUrl(stripMarkdownSymbols(finalText), {
          voice: 'Charon',
          timeoutMs: 6500,
        });
      }

      if (controller.signal.aborted) return;

      const finalSession: ChatSession = {
        ...targetSession,
        messages: [
          ...targetSession.messages,
          { ...placeholderBotMsg, content: finalText },
        ],
        updatedAt: new Date().toISOString(),
      };
      upsertSession(finalSession);
      setLoading(false);

      if (isFirstTurn) {
        void upgradeSessionTitleAsync(sessionId, content, finalText);
      }

      if (autoRead) {
        readReplyAloud(botMsgId, finalText, preloadedUrl);
      }
    };

    const deliverLocalAnswer = async () => {
      const localText = await answerQuestionLocally(
        content,
        {
          name: settings.name,
          gender: settings.gender,
        },
        priorMessages
      );
      await revealWithSyncedVoice(localText);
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

      let accumulated = '';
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

      await revealWithSyncedVoice(accumulated);
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        upsertSession(targetSession);
      } else {
        await deliverLocalAnswer();
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
    }
  };

  const userName = settings.name?.trim();
  const isFemale = settings.gender === 'female';

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[70] h-[100dvh] w-full flex flex-col bg-[#F4F6FA] dark:bg-[#040F1E] text-[#0B1F3A] dark:text-white"
    >
      {/* Top Bar: Right = 3-line Menu drawer toggle + Title, Left = crisp Red X exit button */}
      <header className="shrink-0 pt-safe border-b border-[#0B2442]/10 dark:border-[#E6C677]/20 bg-[#F4F6FA]/95 dark:bg-[#071A31]/95 backdrop-blur-md">
        <div className="h-14 px-4 sm:px-6 max-w-4xl mx-auto flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setShowDrawer(true)}
              aria-label="فتح قائمة المحادثات"
              className="w-10 h-10 rounded-xl bg-[#0B2442]/8 dark:bg-[#E6C677]/15 border border-[#0B2442]/15 dark:border-[#E6C677]/35 text-[#071A31] dark:text-[#F3D992] flex items-center justify-center cursor-pointer hover:border-[#E6C677] shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-full bg-[#071A31] border border-[#E6C677]/65 flex items-center justify-center shadow-sm shrink-0">
                <Sparkles className="w-4 h-4 text-[#F3D992]" />
              </span>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-display font-bold text-[#071A31] dark:text-[#F3D992] leading-tight truncate">
                  اسأل الشيخ
                </h1>
                {activeSession && (
                  <p className="text-[11px] text-[#516278] dark:text-[#9BB0CA] truncate max-w-[180px] sm:max-w-xs">
                    {activeSession.title}
                  </p>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopStreaming();
              stopReading();
              onBack?.();
            }}
            aria-label="إغلاق والخروج من اسأل الشيخ"
            className="w-10 h-10 rounded-xl bg-red-600 hover:bg-red-700 active:scale-95 text-white flex items-center justify-center shadow-sm cursor-pointer transition-all shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Slide-Over Conversations Drawer (ChatGPT-style, isolated sessions) */}
      {showDrawer && (
        <div
          className="fixed inset-0 z-[80] flex"
          dir="rtl"
          role="dialog"
          aria-modal="true"
          aria-label="قائمة المحادثات"
        >
          <aside className="relative z-10 w-[84%] max-w-xs h-full bg-[#F8FAFD] dark:bg-[#071A31] border-l border-[#E6C677]/35 shadow-2xl flex flex-col pt-safe pb-safe">
            <div className="px-4 py-3.5 border-b border-[#0B2442]/10 dark:border-[#E6C677]/20 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C8A24D] dark:text-[#F3D992]" />
                <span className="font-display font-bold text-base text-[#071A31] dark:text-[#F3D992]">
                  المحادثات ({sessions.length})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowDrawer(false)}
                aria-label="إغلاق القائمة"
                className="w-8 h-8 rounded-lg hover:bg-[#0B2442]/10 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3">
              <button
                type="button"
                onClick={startNewChat}
                className="w-full min-h-[46px] rounded-2xl bg-gradient-to-l from-[#F3D992] via-[#E6C677] to-[#C8A24D] text-[#061527] font-display font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer hover:brightness-105"
              >
                <MessageSquarePlus className="w-4 h-4" />
                <span>محادثة جديدة</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 pb-4 space-y-1.5">
              {sessions.length === 0 ? (
                <div className="text-center py-10 px-4 space-y-1.5">
                  <p className="text-xs font-semibold text-[#516278] dark:text-[#9BB0CA]">
                    لا توجد محادثات محفوظة بعد
                  </p>
                  <p className="text-[11px] text-[#6B7E96] dark:text-[#7E96B4]">
                    ابدأ بطرح سؤالك الأول وسنحفظ المحادثة تلقائيًا بعنوان واضح.
                  </p>
                </div>
              ) : (
                sessions.map((s) => {
                  const isActive = s.id === activeId;
                  return (
                    <div
                      key={s.id}
                      className={`group flex items-center gap-1.5 px-2.5 py-2 rounded-2xl border transition-colors ${
                        isActive
                          ? 'bg-[#0B2442] text-[#F3D992] border-[#E6C677]/65'
                          : 'bg-white/70 dark:bg-[#040F1E]/60 border-transparent hover:border-[#E6C677]/35'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          stopStreaming();
                          stopReading();
                          setActiveId(s.id);
                          setError('');
                          setShowDrawer(false);
                        }}
                        className="flex-1 min-w-0 text-right cursor-pointer"
                      >
                        <p className="text-xs sm:text-sm font-semibold truncate">{s.title}</p>
                        <p
                          className={`text-[10px] mt-0.5 tabular-nums ${
                            isActive ? 'text-[#F3D992]/75' : 'text-[#6B7E96] dark:text-[#8CA4C0]'
                          }`}
                        >
                          {s.messages.length} رسالة · {formatSessionDate(s.updatedAt)}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteSession(s.id)}
                        className={`p-2 rounded-xl cursor-pointer shrink-0 ${
                          isActive
                            ? 'text-red-300 hover:bg-white/10'
                            : 'text-red-500 hover:bg-red-500/10'
                        }`}
                        aria-label={`حذف محادثة ${s.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </aside>
          <button
            type="button"
            aria-label="إغلاق قائمة المحادثات"
            onClick={() => setShowDrawer(false)}
            className="flex-1 bg-black/55 backdrop-blur-[2px] cursor-pointer"
          />
        </div>
      )}

      {/* Scrollable Chat Stream */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
        <div className="max-w-3xl mx-auto space-y-6">
          {messages.length === 0 ? (
            <div className="min-h-[60dvh] flex flex-col items-center justify-center text-center space-y-5 px-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-[#071A31] border-2 border-[#E6C677]/70 flex items-center justify-center shadow-lg">
                <Sparkles className="w-8 h-8 text-[#F3D992]" />
              </div>
              <div className="space-y-2 max-w-md">
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#071A31] dark:text-[#F3D992]">
                  {userName ? `أهلًا بك يا ${userName}` : 'السلام عليكم ورحمة الله'}
                </h2>
                <p className="text-sm text-[#4B5D73] dark:text-[#B4C6DC] leading-7">
                  {isFemale
                    ? 'اكتبي سؤالك بحرية كاملة كما يخطر ببالك، وسيتم تحليله والإجابة عليه بدقة من القرآن والسنة الصحيحة وأقوال أهل العلم. وإذا لم تتضح نقطة اكتبي «مش فاهم» وسأبسطها لك فورًا.'
                    : 'اكتب سؤالك بحرية كاملة كما يخطر ببالك، وسيتم تحليله والإجابة عليه بدقة من القرآن والسنة الصحيحة وأقوال أهل العلم. وإذا لم تتضح نقطة اكتب «مش فاهم» وسأبسطها لك فورًا.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] font-semibold">
                <span className="text-emerald-700 dark:text-[#34D399]">آية قرآنية</span>
                <span className="text-amber-700 dark:text-[#F3D992]">حديث بدرجة صحته</span>
                <span className="text-red-600 dark:text-[#F87171]">تحذير أو حكم</span>
              </div>
            </div>
          ) : (
            messages.map((m) => {
              const isSpeakingThis = speakingMsgId === m.id;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${m.role === 'user' ? 'items-start' : 'items-stretch'}`}
                >
                  {m.role === 'user' ? (
                    <div className="max-w-[85%] rounded-3xl rounded-tr-md bg-[#0B2442] border border-[#E6C677]/35 text-white px-5 py-3 text-[15px] leading-7 shadow-sm">
                      {m.content}
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-3xl rounded-tl-md bg-white/95 dark:bg-[#071A31]/92 border border-[#0B2442]/10 dark:border-[#E6C677]/25 px-5 py-4 shadow-sm">
                      <NaturalColoredSheikhText text={m.content} />
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#0B2442]/8 dark:border-white/10">
                        {isSpeakingThis ? (
                          <button
                            type="button"
                            onClick={stopReading}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#E6C677] text-[#061527] px-3.5 py-1.5 text-xs font-bold cursor-pointer"
                          >
                            <Square className="w-3 h-3 fill-current" />
                            <span>إيقاف الصوت</span>
                          </button>
                        ) : audioLoadingMsgId === m.id ? (
                          <button
                            type="button"
                            onClick={stopReading}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#E6C677]/55 px-3.5 py-1.5 text-xs font-medium text-[#071A31] dark:text-[#F3D992] cursor-pointer"
                          >
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>
                              {audioStatusMsg?.msgId === m.id && audioStatusMsg.label
                                ? audioStatusMsg.label
                                : 'جارٍ تجهيز الصوت...'}
                            </span>
                          </button>
                        ) : audioStatusMsg?.msgId === m.id && audioStatusMsg.status === 'error' ? (
                          <button
                            type="button"
                            onClick={() => readReplyAloud(m.id, m.content)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/45 px-3.5 py-1.5 text-xs font-semibold text-amber-800 dark:text-[#F3D992] cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>إعادة تشغيل الصوت</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => readReplyAloud(m.id, m.content)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#0B2442]/8 dark:bg-[#E6C677]/15 hover:bg-[#E6C677]/25 px-3.5 py-1.5 text-xs font-semibold text-[#071A31] dark:text-[#F3D992] cursor-pointer transition-colors"
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>استماع</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            navigator.clipboard?.writeText(stripMarkdownSymbols(m.content))
                          }
                          className="p-2 rounded-full hover:bg-[#0B2442]/8 dark:hover:bg-white/10 cursor-pointer"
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
                          className="p-2 rounded-full hover:bg-[#0B2442]/8 dark:hover:bg-white/10 cursor-pointer"
                          aria-label="مشاركة"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}

          {loading && (
            <div className="inline-flex items-center gap-2.5 rounded-2xl bg-white dark:bg-[#071A31] border border-[#E6C677]/35 px-4 py-3 text-xs font-medium text-[#071A31] dark:text-[#F3D992] shadow-sm">
              <Loader2 className="w-4 h-4 animate-spin text-[#E6C677]" />
              <span>{loadingLabel}</span>
            </div>
          )}

          {error && (
            <p className="text-xs text-amber-600 dark:text-[#F3D992] text-center py-2">
              {error}
            </p>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Bottom Composer Bar */}
      <footer className="shrink-0 pb-safe px-3 sm:px-6 pt-2 pb-2 bg-[#F4F6FA]/95 dark:bg-[#071A31]/95 border-t border-[#0B2442]/10 dark:border-[#E6C677]/20">
        <div className="max-w-3xl mx-auto space-y-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="flex items-center gap-2 rounded-full bg-white dark:bg-[#0B2442] border border-[#0B2442]/18 dark:border-[#E6C677]/38 px-4 py-1.5 shadow-sm focus-within:ring-2 focus-within:ring-[#E6C677]/65"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="اسأل في أي سؤال ديني..."
              className="flex-1 bg-transparent py-2.5 text-[15px] focus:outline-none placeholder:text-[#667A92] dark:placeholder:text-[#8CA4C0]"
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
                className="w-10 h-10 rounded-full bg-gradient-to-br from-[#F3D992] to-[#C8A24D] text-[#061527] flex items-center justify-center disabled:opacity-40 cursor-pointer shrink-0 transition-opacity"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </form>

          {/* Subtle minimal micro-controls beneath composer */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 text-[11px] text-[#516278] dark:text-[#9BB0CA]">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={toggleAutoRead}
                className={`flex items-center gap-1 cursor-pointer ${
                  autoRead ? 'text-[#071A31] dark:text-[#F3D992] font-bold' : ''
                }`}
              >
                {autoRead ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{autoRead ? 'صوت تلقائي' : 'صامت'}</span>
              </button>
              <button
                type="button"
                onClick={() => setStyle((s) => (s === 'simple' ? 'detailed' : 'simple'))}
                className="cursor-pointer hover:text-[#071A31] dark:hover:text-[#F3D992]"
              >
                {style === 'detailed' ? 'تفصيل حسب السؤال' : 'مختصر'}
              </button>
              <button
                type="button"
                onClick={() => setDialect((d) => (d === 'egyptian' ? 'fusha' : 'egyptian'))}
                className="cursor-pointer hover:text-[#071A31] dark:hover:text-[#F3D992]"
              >
                {dialect === 'fusha' ? 'فصحى' : 'مصري مهذب'}
              </button>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowDrawer(true)}
                className="flex items-center gap-1 cursor-pointer hover:text-[#071A31] dark:hover:text-[#F3D992]"
              >
                <Menu className="w-3.5 h-3.5" />
                <span>المحادثات ({sessions.length})</span>
              </button>
              <button
                type="button"
                onClick={startNewChat}
                className="flex items-center gap-1 cursor-pointer hover:text-[#071A31] dark:hover:text-[#F3D992]"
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
