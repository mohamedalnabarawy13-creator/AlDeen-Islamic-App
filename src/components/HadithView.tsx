import React, { useState } from 'react';
import { Bookmark, Copy, Loader2, Search, Share2 } from 'lucide-react';
import { apiUrl, formatApiErrorMessage, safeParseJson } from '../services/api';
import { HADITH_CATEGORIES, HADITH_LIST } from '../data/hadithData';
import { BookmarkItem } from '../types/app';
import { PageHeader, TTSButton } from './CommonUI';

function normArH(s: string): string {
  return s
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\u0600-\u06FF\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findLocalHadith(rawQuery: string) {
  const nq = normArH(rawQuery);
  const words = nq.split(' ').filter((w) => w.length >= 2);
  const synMap: Array<{ keys: string[]; cat: string }> = [
    { keys: ['امتحان', 'مذاكر', 'علم', 'دراس', 'نجاح'], cat: 'knowledge' },
    { keys: ['حزن', 'هم', 'صبر', 'ضيق', 'مضايق', 'تعب', 'بلاء'], cat: 'patience' },
    { keys: ['رزق', 'فلوس', 'مال', 'عمل', 'شغل'], cat: 'rizq' },
    { keys: ['والد', 'امي', 'ابي', 'بر'], cat: 'parents' },
    { keys: ['غضب', 'خلق', 'صدق', 'عصبي'], cat: 'akhlaq' },
    { keys: ['توب', 'ذنب', 'استغفر'], cat: 'repentance' },
    { keys: ['دعا', 'ذكر'], cat: 'dua' },
    { keys: ['صلا', 'مسجد', 'فجر'], cat: 'prayer' },
    { keys: ['صوم', 'رمضان', 'صيام'], cat: 'fasting' },
    { keys: ['صدق', 'انفاق', 'تصدق'], cat: 'charity' },
  ];
  const matchedCats = new Set<string>();
  for (const m of synMap) {
    if (m.keys.some((k) => nq.includes(normArH(k)))) matchedCats.add(m.cat);
  }
  const scored = HADITH_LIST.map((h) => {
    const hay = normArH(`${h.text} ${h.explanation} ${h.benefits} ${h.source} ${h.narrator}`);
    let score = matchedCats.has(h.category) ? 4 : 0;
    for (const w of words) {
      if (hay.includes(w)) score += 2;
    }
    return { h, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const chosen = scored.length > 0 ? scored.map((s) => s.h) : HADITH_LIST.slice(0, 3);
  return {
    intro: `أحاديث نبوية موثّقة من مكتبة التطبيق مرتبطة بـ «${rawQuery.trim()}»:`,
    items: chosen.map((h) => ({
      title: HADITH_CATEGORIES.find((c) => c.id === h.category)?.title || 'حديث شريف',
      text: h.text,
      source: `${h.source} · الراوي: ${h.narrator}`,
      authenticity: h.grade,
      reason: h.explanation,
    })),
  };
}

export function HadithView({
  onSaveBookmark,
  onBack,
}: {
  onSaveBookmark: (item: BookmarkItem) => void;
  onBack?: () => void;
}) {
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<{
    intro: string;
    items: Array<{ title: string; text: string; source: string; authenticity: string; reason: string }>;
  } | null>(null);
  const [aiError, setAiError] = useState('');
  const [feedbackId, setFeedbackId] = useState('');

  const handleSmartSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setAiError('');
    setAiResult(null);
    if (!navigator.onLine) {
      setAiResult(findLocalHadith(query));
      setAiError('أنت غير متصل بالإنترنت — عرضنا لك أحاديث موثّقة من مكتبة التطبيق.');
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch(apiUrl('/api/search/spiritual'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, scope: 'hadith' }),
      });
      const json = await safeParseJson<{
        intro: string;
        items: Array<{ title: string; text: string; source: string; authenticity: string; reason: string }>;
        error?: string;
      }>(res);
      if (!res.ok) throw new Error(json.error || 'تعذر البحث الآن.');
      setAiResult(json);
    } catch (err) {
      setAiResult(findLocalHadith(query));
      setAiError(`${formatApiErrorMessage(err)} تم عرض أحاديث موثّقة من مكتبة التطبيق بدلًا من ذلك.`);
    } finally {
      setAiLoading(false);
    }
  };

  const localMatches = query.trim().length >= 2
    ? HADITH_LIST.filter(
        (h) =>
          h.text.includes(query) ||
          h.explanation.includes(query) ||
          h.source.includes(query) ||
          h.narrator.includes(query)
      )
    : [];

  if (selectedCat) {
    const cat = HADITH_CATEGORIES.find((c) => c.id === selectedCat);
    const items = HADITH_LIST.filter((h) => h.category === selectedCat);
    return (
      <div className="space-y-4 pb-10">
        <PageHeader
          title={`أحاديث في ${cat?.title || ''}`}
          subtitle={`${items.length} حديثًا موثقًا · نميّز بوضوح بين الصحيح والحسن`}
          onBack={() => setSelectedCat(null)}
        />

        <div className="space-y-3.5">
          {items.map((h) => (
            <div
              key={h.id}
              className="p-5 rounded-2xl bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A6721] dark:text-[#DFC389]">
                <span>{h.source}{h.number ? ` (${h.number})` : ''}</span>
                <span>درجة الحديث: {h.grade}</span>
              </div>
              <p className="text-lg sm:text-xl font-display leading-10 text-[#12241E] dark:text-[#F0EDE5]">
                {h.text}
              </p>
              <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                الراوي: {h.narrator}
              </p>
              <div className="pt-2 border-t border-[#064E3B]/8 dark:border-white/10 space-y-1.5 text-sm leading-7">
                <p><strong>الشرح:</strong> {h.explanation}</p>
                <p><strong>الفائدة المستفادة:</strong> {h.benefits}</p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <TTSButton text={`${h.text} — ${h.explanation}`} />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveBookmark({
                        id: `hadith-${h.id}`,
                        type: 'hadith',
                        title: `حديث في ${cat?.title || ''}`,
                        text: h.text,
                        source: `${h.source} (${h.grade})`,
                        createdAt: new Date().toISOString(),
                      });
                      setFeedbackId(h.id);
                    }}
                    className="p-2 rounded-lg border border-[#064E3B]/20 dark:border-white/20 cursor-pointer"
                    aria-label="حفظ"
                  >
                    <Bookmark className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(`${h.text}\nالراوي: ${h.narrator} | المصدر: ${h.source} (${h.grade})`);
                      setFeedbackId(h.id);
                    }}
                    className="p-2 rounded-lg border border-[#064E3B]/20 dark:border-white/20 cursor-pointer"
                    aria-label="نسخ"
                  >
                    <Copy className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const txt = `${h.text}\n${h.source} (${h.grade}) — الدين الإسلامي`;
                      if (navigator.share) navigator.share({ text: txt }).catch(() => {});
                      else navigator.clipboard?.writeText(txt);
                    }}
                    className="p-2 rounded-lg border border-[#064E3B]/20 dark:border-white/20 cursor-pointer"
                    aria-label="مشاركة"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              {feedbackId === h.id && (
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">تم الحفظ / النسخ.</p>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="السنة النبوية والحديث"
        subtitle="عن ماذا تريد أن تقرأ اليوم؟"
        onBack={onBack}
      />

      <form onSubmit={handleSmartSearch} className="flex gap-2">
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث بنص الحديث أو موضوع أو موقف (مثال: بر الوالدين، الصبر، الغضب)..."
          className="flex-1 rounded-xl border border-[#064E3B]/20 dark:border-white/20 bg-white dark:bg-[#0F231C] px-4 py-2.5 text-sm"
        />
        <button
          type="submit"
          disabled={aiLoading}
          className="px-4 rounded-xl bg-[#064E3B] text-white text-sm flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          <span>بحث</span>
        </button>
      </form>

      {aiError && <p className="text-xs text-amber-700 dark:text-amber-400">{aiError}</p>}

      {localMatches.length > 0 && (
        <div className="rounded-2xl p-4 bg-white dark:bg-[#0F231C] border border-[#064E3B]/15 dark:border-white/15 space-y-3">
          <p className="text-xs font-semibold text-[#064E3B] dark:text-[#DFC389]">
            نتائج محلية موثقة ({localMatches.length})
          </p>
          {localMatches.map((h) => (
            <div key={h.id} className="pt-2 border-t border-[#064E3B]/8 dark:border-white/10 space-y-1">
              <p className="font-display text-base leading-8">{h.text}</p>
              <p className="text-xs text-[#8A6721] dark:text-[#DFC389]">
                {h.source} · {h.grade} · {h.narrator}
              </p>
            </div>
          ))}
        </div>
      )}

      {aiResult && (
        <div className="rounded-2xl p-4 bg-[#F6F0E1] dark:bg-[#172A22] border border-[#C5A059]/40 space-y-3">
          <p className="text-xs font-semibold">{aiResult.intro}</p>
          {aiResult.items.map((it, idx) => (
            <div key={idx} className="p-3.5 rounded-xl bg-white dark:bg-[#0F231C] space-y-1">
              <div className="flex justify-between text-xs text-[#8A6721] dark:text-[#DFC389]">
                <span className="font-bold">{it.title}</span>
                <span>{it.authenticity}</span>
              </div>
              <p className="font-display text-base leading-8">{it.text}</p>
              <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">{it.reason} · {it.source}</p>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {HADITH_CATEGORIES.map((c) => {
          const count = HADITH_LIST.filter((h) => h.category === c.id).length;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCat(c.id)}
              className="p-5 rounded-2xl bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 text-right hover:border-[#064E3B]/40 cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-display font-bold">{c.title}</h2>
                <span className="text-xs tabular-nums text-[#8A6721] dark:text-[#DFC389]">{count}</span>
              </div>
              <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">{c.subtitle}</p>
            </button>
          );
        })}
      </div>

      <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] leading-6">
        المصادر المعتمدة: صحيح البخاري، صحيح مسلم، سنن أبي داود، جامع الترمذي، سنن النسائي، سنن ابن ماجه، وموطأ مالك. لا يُعرض حديث ضعيف أو موضوع على أنه صحيح.
      </p>
    </div>
  );
}
