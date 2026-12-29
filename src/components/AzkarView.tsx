import React, { useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Loader2,
  RotateCcw,
  Search,
  Share2,
} from 'lucide-react';
import { DUA_CATEGORIES, DUAS_LIST, TASBEEH_PHRASES } from '../data/duasData';
import { apiUrl, formatApiErrorMessage, safeParseJson } from '../services/api';
import { storage } from '../services/storage';
import { BookmarkItem } from '../types/app';
import { PageHeader, TTSButton } from './CommonUI';

function normAr(s: string): string {
  return s
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\u0600-\u06FF\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const DUA_SYNONYMS: Array<{ keys: string[]; terms: string[] }> = [
  { keys: ['امتحان', 'اختبار', 'مذاكر', 'دراس', 'نجاح', 'توفيق', 'صعب'], terms: ['علم', 'فهم', 'يسر', 'سهل', 'صعب', 'اشرح', 'صدري', 'مذاكر', 'امتحان', 'علما نافعا'] },
  { keys: ['حزن', 'زعلان', 'مضايق', 'ضيق', 'مخنوق', 'هم', 'غم', 'كرب', 'اكتئاب'], terms: ['هم', 'حزن', 'كرب', 'فرج', 'عجز', 'اشرح', 'يسر', 'استغيث'] },
  { keys: ['رزق', 'فلوس', 'مال', 'شغل', 'عمل', 'فقر', 'دين', 'ديون'], terms: ['رزق', 'مال', 'دين', 'غني', 'فقر', 'طيب', 'برك', 'حلال'] },
  { keys: ['شفا', 'مريض', 'مرض', 'تعب', 'وجع', 'الم'], terms: ['شفا', 'عافي', 'بدن', 'سقم', 'مريض', 'برئ'] },
  { keys: ['توب', 'ذنب', 'استغفر', 'معصي', 'غفران', 'مغفر'], terms: ['اغفر', 'توب', 'ذنب', 'عفو', 'رحم', 'استغفار'] },
  { keys: ['والد', 'امي', 'ابي', 'بابا', 'ماما', 'ابوي'], terms: ['والد', 'ارحمهما', 'اغفر لي ولوالدي', 'صغيرا'] },
  { keys: ['خوف', 'قلق', 'توتر', 'خايف'], terms: ['امن', 'روع', 'خوف', 'سكين', 'توكل', 'حسبنا', 'يعصم'] },
  { keys: ['سفر', 'طريق', 'مسافر'], terms: ['سفر', 'طريق', 'رفيق', 'اهل'] },
  { keys: ['نوم', 'نام', 'ارق'], terms: ['نوم', 'باسمك', 'اضطجع', 'ليل'] },
];

function findLocalDuas(rawQuery: string) {
  const nq = normAr(rawQuery);
  const queryWords = nq.split(' ').filter((w) => w.length >= 2);
  const expanded = new Set<string>(queryWords);
  for (const group of DUA_SYNONYMS) {
    if (group.keys.some((k) => nq.includes(normAr(k)))) {
      group.terms.forEach((t) => expanded.add(normAr(t)));
    }
  }
  const scored = DUAS_LIST.map((d) => {
    const hay = normAr(`${d.text} ${d.meaning} ${d.source} ${d.category}`);
    let score = 0;
    for (const term of expanded) {
      if (hay.includes(term)) score += queryWords.includes(term) ? 3 : 2;
    }
    if (d.category === 'situations' && score > 0) score += 2;
    return { dua: d, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4);

  const chosen = scored.length > 0 ? scored.map((s) => s.dua) : DUAS_LIST.filter((d) => d.category === 'situations').slice(0, 3);
  return {
    intro:
      scored.length > 0
        ? `نتائج موثّقة من مكتبة الأذكار داخل التطبيق لحالتك «${rawQuery.trim()}»:`
        : `أدعية جامعة موثّقة من مكتبة التطبيق تناسب كل حال وتفريج هم:`,
    items: chosen.map((d) => ({
      title: DUA_CATEGORIES.find((c) => c.id === d.category)?.title || 'دعاء موثّق',
      text: d.text,
      source: d.source,
      authenticity: d.authenticity,
      reason: d.meaning,
    })),
  };
}

export function AzkarView({
  onSaveBookmark,
  onOpenTasbeeh,
  onBack,
}: {
  onSaveBookmark: (item: BookmarkItem) => void;
  onOpenTasbeeh?: () => void;
  onBack?: () => void;
}) {
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [copiedId, setCopiedId] = useState('');

  // Electronic Tasbeeh
  const [tasbeeh, setTasbeeh] = useState(() => storage.getTasbeehState());

  // Semantic problem search
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState<{
    intro: string;
    items: Array<{ title: string; text: string; source: string; authenticity: string; reason: string }>;
  } | null>(null);

  const handleSpiritualSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setAiError('');
    setAiResult(null);
    if (!navigator.onLine) {
      setAiResult(findLocalDuas(query));
      setAiError('أنت غير متصل بالإنترنت — عرضنا لك أدعية موثّقة من مكتبة التطبيق.');
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch(apiUrl('/api/search/spiritual'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, scope: 'dua' }),
      });
      const json = await safeParseJson<{
        intro: string;
        items: Array<{ title: string; text: string; source: string; authenticity: string; reason: string }>;
        error?: string;
      }>(res);
      if (!res.ok) throw new Error(json.error || 'تعذر البحث الآن.');
      setAiResult(json);
    } catch (err) {
      setAiResult(findLocalDuas(query));
      setAiError(`${formatApiErrorMessage(err)} تم عرض أدعية موثّقة من مكتبة التطبيق بدلًا من ذلك.`);
    } finally {
      setAiLoading(false);
    }
  };

  const incrementTasbeeh = () => {
    const next = {
      ...tasbeeh,
      count: tasbeeh.count + 1,
      total: tasbeeh.total + 1,
    };
    setTasbeeh(next);
    storage.saveTasbeehState(next);
    if (navigator.vibrate) navigator.vibrate(15);
  };

  if (selectedCat === 'tasbeeh') {
    return (
      <div className="space-y-6 pb-10 max-w-xl mx-auto">
        <PageHeader
          title="السبحة الإلكترونية"
          subtitle={`إجمالي التسبيحات المحفوظة: ${tasbeeh.total}`}
          onBack={() => setSelectedCat(null)}
        />

        <div className="rounded-2xl p-6 bg-white dark:bg-[#0F231C] border border-[#064E3B]/12 dark:border-white/12 text-center space-y-6">
          <select
            value={tasbeeh.phraseIdx}
            onChange={(e) => {
              const next = { ...tasbeeh, phraseIdx: Number(e.target.value), count: 0 };
              setTasbeeh(next);
              storage.saveTasbeehState(next);
            }}
            className="w-full rounded-xl border border-[#064E3B]/20 dark:border-white/20 bg-transparent px-4 py-2.5 text-sm font-medium text-center"
          >
            {TASBEEH_PHRASES.map((p, idx) => (
              <option key={p} value={idx} className="bg-white dark:bg-[#0F231C]">
                {p}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={incrementTasbeeh}
            className="mx-auto w-48 h-48 rounded-full bg-[#064E3B] hover:bg-[#043326] text-white flex flex-col items-center justify-center shadow-lg cursor-pointer transition-transform active:scale-95 border-4 border-[#C5A059]/60"
          >
            <span className="text-5xl font-bold tabular-nums">{tasbeeh.count}</span>
            <span className="text-xs text-[#DFC389] mt-2">اضغط للتسبيح</span>
          </button>

          <p className="text-base font-display font-bold text-[#064E3B] dark:text-[#DFC389]">
            {TASBEEH_PHRASES[tasbeeh.phraseIdx]}
          </p>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                const next = { ...tasbeeh, count: 0 };
                setTasbeeh(next);
                storage.saveTasbeehState(next);
              }}
              className="px-4 py-2 rounded-xl border border-[#064E3B]/20 dark:border-white/20 text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>تصفير العداد</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (selectedCat) {
    const cat = DUA_CATEGORIES.find((c) => c.id === selectedCat);
    const items = DUAS_LIST.filter((d) => d.category === selectedCat);
    return (
      <div className="space-y-4 pb-10">
        <PageHeader
          title={cat?.title || 'الأذكار والأدعية'}
          subtitle={`${items.length} ذكرًا ودعاءً موثقًا`}
          onBack={() => setSelectedCat(null)}
        />

        <div className="space-y-3.5">
          {items.map((d) => {
            const current = counts[d.id] || 0;
            const done = current >= d.repeat;
            return (
              <div
                key={d.id}
                className={`p-5 rounded-2xl border bg-white dark:bg-[#0F231C] space-y-3 transition-colors ${
                  done
                    ? 'border-emerald-600/50 bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'border-[#064E3B]/10 dark:border-white/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs text-[#8A6721] dark:text-[#DFC389]">
                  <span>{d.source}</span>
                  <span>{d.authenticity}</span>
                </div>
                <p className="text-lg sm:text-xl font-display leading-10 text-[#12241E] dark:text-[#F0EDE5]">
                  {d.text}
                </p>
                <p className="text-xs sm:text-sm text-[#4A5E56] dark:text-[#A3B6AE] leading-6">
                  {d.meaning}
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#064E3B]/8 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() =>
                      setCounts((prev) => ({
                        ...prev,
                        [d.id]: Math.min(d.repeat, (prev[d.id] || 0) + 1),
                      }))
                    }
                    className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold tabular-nums flex items-center gap-2 cursor-pointer ${
                      done
                        ? 'bg-emerald-700 text-white'
                        : 'bg-[#064E3B] text-white hover:bg-[#043326]'
                    }`}
                  >
                    {done && <Check className="w-3.5 h-3.5" />}
                    <span>التكرار: {current} / {d.repeat}</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <TTSButton text={d.text} />
                    <button
                      type="button"
                      onClick={() => {
                        onSaveBookmark({
                          id: `dua-${d.id}`,
                          type: 'dua',
                          title: cat?.title || 'دعاء',
                          text: d.text,
                          source: d.source,
                          createdAt: new Date().toISOString(),
                        });
                        setCopiedId(d.id);
                      }}
                      className="p-2 rounded-lg border border-[#064E3B]/20 dark:border-white/20 cursor-pointer"
                      aria-label="حفظ في المفضلة"
                    >
                      <Bookmark className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(`${d.text}\n(${d.source})`);
                        setCopiedId(d.id);
                      }}
                      className="p-2 rounded-lg border border-[#064E3B]/20 dark:border-white/20 cursor-pointer"
                      aria-label="نسخ"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const txt = `${d.text}\n(${d.source}) — تطبيق الدين الإسلامي`;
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
                {copiedId === d.id && (
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400">تم الحفظ / النسخ.</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="الأذكار والأدعية"
        subtitle="ماذا تريد اليوم؟"
        onBack={onBack}
        rightSlot={
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            className="min-h-[42px] px-3 rounded-xl border border-[#064E3B]/20 dark:border-white/20 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>ابحث عن دعاء</span>
          </button>
        }
      />

      {searchOpen && (
        <div className="rounded-2xl p-5 bg-white dark:bg-[#0F231C] border border-[#C5A059]/40 space-y-4">
          <p className="text-sm font-semibold">
            اكتب اسم الدعاء أو عبّر عن شعورك أو مشكلتك بلغتك العادية:
          </p>
          <form onSubmit={handleSpiritualSearch} className="flex gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="مثال: أشعر بالحزن، أريد دعاء للرزق، عندي امتحان..."
              className="flex-1 rounded-xl border border-[#064E3B]/20 dark:border-white/20 bg-transparent px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={aiLoading}
              className="px-5 rounded-xl bg-[#064E3B] text-white text-sm cursor-pointer disabled:opacity-60"
            >
              {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'بحث'}
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {['أشعر بالحزن', 'أريد دعاء للرزق', 'عندي امتحان', 'أريد التوبة', 'أريد دعاء للشفاء', 'أريد الدعاء لوالدي'].map(
              (chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setQuery(chip)}
                  className="px-3 py-1.5 rounded-lg border border-[#064E3B]/15 dark:border-white/15 text-xs hover:bg-[#064E3B]/5 cursor-pointer"
                >
                  {chip}
                </button>
              )
            )}
          </div>

          {aiError && <p className="text-xs text-amber-700 dark:text-amber-400">{aiError}</p>}

          {aiResult && (
            <div className="space-y-3 pt-2 border-t border-[#064E3B]/10 dark:border-white/10">
              <p className="text-xs text-[#4A5E56] dark:text-[#A3B6AE]">{aiResult.intro}</p>
              {aiResult.items.map((item, idx) => (
                <div key={idx} className="p-4 rounded-xl bg-[#F7F6F2] dark:bg-[#0B1B15] space-y-1.5">
                  <div className="flex justify-between text-xs text-[#8A6721] dark:text-[#DFC389]">
                    <span className="font-semibold">{item.title}</span>
                    <span>{item.authenticity}</span>
                  </div>
                  <p className="font-display text-lg leading-9">{item.text}</p>
                  <p className="text-xs text-[#4A5E56] dark:text-[#A3B6AE]">{item.reason}</p>
                  <p className="text-[11px] opacity-70">{item.source}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {DUA_CATEGORIES.map((c) => {
          const count = DUAS_LIST.filter((d) => d.category === c.id).length;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCat(c.id)}
              className="p-5 rounded-2xl bg-white dark:bg-[#0F231C] border border-[#064E3B]/10 dark:border-white/10 text-right hover:border-[#064E3B]/40 cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-display font-bold">{c.title}</h2>
                <span className="text-xs tabular-nums text-[#8A6721] dark:text-[#DFC389]">
                  {count}
                </span>
              </div>
              <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] leading-5">{c.subtitle}</p>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => (onOpenTasbeeh ? onOpenTasbeeh() : setSelectedCat('tasbeeh'))}
          className="p-5 rounded-2xl bg-[#F6F0E1] dark:bg-[#172A22] border border-[#C5A059]/45 text-right cursor-pointer space-y-1"
        >
          <h2 className="text-base font-display font-bold text-[#064E3B] dark:text-[#DFC389]">
            السبحة الإلكترونية الناطقة
          </h2>
          <p className="text-xs text-[#4A5E56] dark:text-[#A3B6AE]">
            شاشة مستقلة · تكرر الذكر بصوت فوري مع كل ضغطة
          </p>
        </button>
      </div>
    </div>
  );
}
