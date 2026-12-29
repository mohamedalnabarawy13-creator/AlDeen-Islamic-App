import React, { useState } from 'react';
import {
  BookOpen,
  BookText,
  GraduationCap,
  HelpCircle,
  Library,
  Loader2,
  MessageSquare,
  Mic,
  PenLine,
  Radio,
  ScrollText,
  Search,
  Sparkles,
} from 'lucide-react';
import { ENCYCLOPEDIA_TOPICS, EncyclopediaTopic, STORIES_DATA, StoryEntry } from '../data/contentData';
import { SURAHS } from '../data/quranMeta';
import { apiUrl, safeParseJson } from '../services/api';
import { AppScreen, SurahMeta, UserSettings } from '../types/app';
import { PageHeader, TTSButton } from './CommonUI';
import { StoryNarratorView } from './StoryNarratorView';

// Hub for the "المحتوى الإسلامي" Bottom Tab
export function ContentHubView({ onNavigate, onExit }: { onNavigate: (s: AppScreen) => void; onExit?: () => void }) {
  const items: Array<{ id: AppScreen; title: string; desc: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'hadith', title: 'السنة النبوية والحديث', desc: 'أحاديث صحيحة وموثقة ومصنفة مع الشرح والفوائد والدرجة', icon: ScrollText },
    { id: 'encyclopedia', title: 'الموسوعة الإسلامية', desc: `${ENCYCLOPEDIA_TOPICS.length} محورًا جاهزًا: العقيدة، الفقه، السيرة، الأنبياء، أسماء الله الحسنى...`, icon: BookText },
    { id: 'stories', title: 'القصص ومواقف اليوم', desc: 'قصص موثقة + اكتب موقفك اليوم لتتحول لقصة مسموعة كلمة بكلمة', icon: Library },
    { id: 'tajweed', title: 'تعليم التجويد اليومي', desc: 'معلم تفاعلي يومي مع تنبيه بموعد الدرس ودائرة على موضع الحكم', icon: GraduationCap },
    { id: 'memorize', title: 'اختبار الحفظ والتحكيم', desc: 'اختبار حفظ + لجنة تحكيم للترتيل والتجويد بنسب مئوية', icon: HelpCircle },
    { id: 'radio', title: 'الإذاعة المباشرة', desc: 'إذاعة القرآن الكريم من القاهرة وبث إذاعي مباشر حقيقي', icon: Radio },
    { id: 'sheikh', title: 'اسأل الشيخ (قراءة تلقائية)', desc: 'رد فوري متدفق بالألوان مع قراءة صوتية تلقائية سريعة', icon: MessageSquare },
  ];

  return (
    <div className="space-y-5 pb-10">
      <PageHeader title="المحتوى الإسلامي" subtitle="العلم الموثق، القصص، التجويد، الحفظ، والإذاعة المباشرة" onExit={onExit} />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {items.map((it) => {
          const Icon = it.icon;
          return (
            <button
              key={it.id}
              type="button"
              onClick={() => onNavigate(it.id)}
              className="p-5 rounded-2xl bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 text-right flex items-start gap-3.5 hover:border-[#0B2442]/40 cursor-pointer transition-colors"
            >
              <span className="w-11 h-11 rounded-xl bg-[#0B2442]/10 dark:bg-[#E6C677]/15 text-[#0B2442] dark:text-[#E6C677] flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-display font-bold">{it.title}</h2>
                <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] mt-1 leading-6">{it.desc}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const QUICK_STORY_TOPICS = [
  'أصحاب الكهف',
  'غزوة بدر',
  'الإسراء والمعراج',
  'قصة ذي القرنين',
  'سليمان والنملة',
  'صلح الحديبية',
];

const QUICK_SITUATION_IDEAS = [
  'زعلت النهاردة من صاحبي في الشغل أو المدرسة وعايز أرتاح',
  'حاسس إني مقصر في الصلاة ومحتاج تشجيع يبدأ معايا',
  'عملت موقف كويس وساعدت حد النهاردة بس ما حدش شكرني',
  'خايف من امتحان أو خطوة جديدة في حياتي',
];

export function StoriesView({
  settings,
  onOpenMushafPage,
  onBack,
}: {
  settings: UserSettings;
  onOpenMushafPage: (page: number) => void;
  onBack: () => void;
}) {
  const [tab, setTab] = useState<'stories' | 'situation' | 'surahs'>('stories');
  const [selectedStory, setSelectedStory] = useState<StoryEntry | null>(null);
  const [storySearch, setStorySearch] = useState('');
  const [situationInput, setSituationInput] = useState('');
  const [narrating, setNarrating] = useState<{
    query?: string;
    situationText?: string;
    existingStory?: StoryEntry;
  } | null>(null);
  const [surahQuery, setSurahQuery] = useState('');
  const [selectedSurah, setSelectedSurah] = useState<SurahMeta | null>(null);
  const [surahInfo, setSurahInfo] = useState<Record<string, any> | null>(null);
  const [loadingSurah, setLoadingSurah] = useState(false);
  const [surahError, setSurahError] = useState('');

  const openSurahStory = async (s: SurahMeta) => {
    setSelectedSurah(s);
    setSurahInfo(null);
    setSurahError('');
    if (!navigator.onLine) {
      setSurahError('عرض القصة والشرح التفصيلي للسورة يتطلب اتصالًا بالإنترنت.');
      return;
    }
    setLoadingSurah(true);
    try {
      const res = await fetch(apiUrl('/api/quran/about-surah'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          surahNumber: s.number,
          surahName: s.name,
          revelationType: s.revelationType,
          ayahCount: s.ayahCount,
        }),
      });
      const json = await safeParseJson<Record<string, any> & { error?: string }>(res);
      if (!res.ok) throw new Error(json.error || 'تعذر التحميل.');
      setSurahInfo(json);
    } catch (e) {
      setSurahError(e instanceof Error ? e.message : 'تعذر الاتصال.');
    } finally {
      setLoadingSurah(false);
    }
  };

  if (narrating) {
    return (
      <StoryNarratorView
        settings={settings}
        query={narrating.query}
        situationText={narrating.situationText}
        existingStory={narrating.existingStory}
        onClose={() => setNarrating(null)}
      />
    );
  }

  if (selectedStory) {
    return (
      <div className="space-y-5 pb-10 max-w-3xl mx-auto">
        <PageHeader
          title={selectedStory.title}
          subtitle={`${selectedStory.categoryLabel} · ${selectedStory.source}`}
          onBack={() => setSelectedStory(null)}
          rightSlot={
            <button
              type="button"
              onClick={() => setNarrating({ existingStory: selectedStory })}
              className="min-h-[42px] px-4 rounded-xl bg-[#0B2442] text-[#F3D992] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>قراءة تلقائية كلمة بكلمة</span>
            </button>
          }
        />
        <article className="rounded-2xl p-6 bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 space-y-4 text-base leading-8">
          {selectedStory.content.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
          <div className="p-4 rounded-xl bg-[#EDF1F7] dark:bg-[#172A22] border border-[#E6C677]/35 text-sm">
            <strong className="text-[#8A6721] dark:text-[#E6C677]">الدرس المستفاد: </strong>
            {selectedStory.lesson}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#0B2442]/10 dark:border-white/10">
            <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">المصدر: {selectedStory.source}</p>
            <button
              type="button"
              onClick={() => setNarrating({ existingStory: selectedStory })}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-l from-[#F3D992] to-[#E6C677] text-[#061527] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              <span>استمع فورًا (كلمة بكلمة)</span>
            </button>
          </div>
        </article>
      </div>
    );
  }

  if (selectedSurah) {
    return (
      <div className="space-y-5 pb-10 max-w-3xl mx-auto">
        <PageHeader
          title={`قصة ومعلومات سورة ${selectedSurah.name}`}
          subtitle={`${selectedSurah.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} · ${selectedSurah.ayahCount} آية · جزء ${selectedSurah.startJuz}`}
          onBack={() => setSelectedSurah(null)}
          rightSlot={
            <button
              type="button"
              onClick={() => onOpenMushafPage(selectedSurah.startPage)}
              className="px-3.5 py-2 rounded-xl bg-[#0B2442] text-white text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>فتح في المصحف</span>
            </button>
          }
        />

        <div className="rounded-2xl p-6 bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 space-y-4 text-sm leading-7">
          {loadingSurah && (
            <div className="py-12 text-center space-y-2">
              <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#0B2442] dark:text-[#E6C677]" />
              <p>جارٍ إعداد قصة ومعلومات سورة {selectedSurah.name}...</p>
            </div>
          )}
          {surahError && <p className="text-amber-700 dark:text-amber-400 text-center py-6">{surahError}</p>}
          {surahInfo && (
            <>
              <div className="flex justify-end">
                <TTSButton
                  text={`سورة ${selectedSurah.name}. سبب التسمية: ${surahInfo.namingReason}. سياق النزول: ${surahInfo.contextOfRevelation}`}
                  label="استماع للشرح"
                />
              </div>
              <div>
                <h3 className="font-bold text-[#0B2442] dark:text-[#E6C677]">سبب التسمية</h3>
                <p>{surahInfo.namingReason}</p>
              </div>
              <div>
                <h3 className="font-bold text-[#0B2442] dark:text-[#E6C677]">سياق النزول</h3>
                <p>{surahInfo.contextOfRevelation}</p>
              </div>
              <div>
                <h3 className="font-bold text-[#0B2442] dark:text-[#E6C677]">أسباب النزول الثابتة</h3>
                <p>{surahInfo.confirmedReasons}</p>
              </div>
              <div>
                <h3 className="font-bold text-[#8A6721] dark:text-[#E6C677]">الروايات المختلف فيها</h3>
                <p>{surahInfo.disputedReports}</p>
              </div>
              {Array.isArray(surahInfo.storiesInSurah) && surahInfo.storiesInSurah.length > 0 && (
                <div>
                  <h3 className="font-bold text-[#0B2442] dark:text-[#E6C677]">القصص الواردة فيها</h3>
                  <ul className="list-disc list-inside space-y-1">
                    {surahInfo.storiesInSurah.map((x: string, i: number) => <li key={i}>{x}</li>)}
                  </ul>
                </div>
              )}
              {Array.isArray(surahInfo.lessonsLearned) && surahInfo.lessonsLearned.length > 0 && (
                <div>
                  <h3 className="font-bold text-[#0B2442] dark:text-[#E6C677]">المقاصد والدروس المستفادة</h3>
                  <ul className="list-disc list-inside space-y-1">
                    {surahInfo.lessonsLearned.map((x: string, i: number) => <li key={i}>{x}</li>)}
                  </ul>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="القصص والسيرة ومواقفك"
        subtitle="تُقرأ تلقائيًا فورًا وتظهر كلمةً بكلمة حتى النهاية"
        onBack={onBack}
      />

      {/* Crisp Tabs: قصص / صور ومواقف اليوم / قصص سور القرآن */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl bg-[#0B2442]/10 dark:bg-white/10 w-fit">
        <button
          type="button"
          onClick={() => setTab('stories')}
          className={`px-4 py-2 rounded-lg text-xs sm:text-sm cursor-pointer transition-colors ${
            tab === 'stories'
              ? 'bg-[#0B2442] text-[#F3D992] font-bold shadow-sm'
              : 'hover:bg-white/40 dark:hover:bg-white/10'
          }`}
        >
          القصص والسيرة
        </button>
        <button
          type="button"
          onClick={() => setTab('situation')}
          className={`px-4 py-2 rounded-lg text-xs sm:text-sm cursor-pointer transition-colors flex items-center gap-1.5 ${
            tab === 'situation'
              ? 'bg-[#0B2442] text-[#F3D992] font-bold shadow-sm'
              : 'hover:bg-white/40 dark:hover:bg-white/10'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>صور ومواقف اليوم</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('surahs')}
          className={`px-4 py-2 rounded-lg text-xs sm:text-sm cursor-pointer transition-colors ${
            tab === 'surahs'
              ? 'bg-[#0B2442] text-[#F3D992] font-bold shadow-sm'
              : 'hover:bg-white/40 dark:hover:bg-white/10'
          }`}
        >
          قصص سور القرآن (114)
        </button>
      </div>

      {tab === 'stories' && (
        <div className="space-y-4">
          {/* Search any Story or Seerah Event & Launch Instant Voice Narrator */}
          <div className="rounded-2xl p-4 bg-gradient-to-l from-[#071A31] to-[#0B2442] border border-[#E6C677]/40 text-white space-y-3">
            <div className="flex items-center gap-2">
              <Mic className="w-4 h-4 text-[#F3D992]" />
              <p className="text-sm font-display font-bold text-[#F3D992]">
                ابحث عن أي قصة أو حدث في السيرة النبوية وتبدأ قراءتها تلقائيًا كلمةً بكلمة
              </p>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!storySearch.trim()) return;
                setNarrating({ query: storySearch.trim() });
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#0B2442]/60" />
                <input
                  type="text"
                  value={storySearch}
                  onChange={(e) => setStorySearch(e.target.value)}
                  placeholder="مثال: أصحاب الكهف، غزوة بدر، قصة يوسف..."
                  className="w-full rounded-xl bg-white text-[#0B1F3A] pr-10 pl-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#F3D992]"
                />
              </div>
              <button
                type="submit"
                disabled={!storySearch.trim()}
                className="min-h-[42px] px-5 rounded-xl bg-gradient-to-l from-[#F3D992] to-[#E6C677] text-[#061527] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Mic className="w-4 h-4" />
                <span>احكيها لي الآن</span>
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_STORY_TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => setNarrating({ query: topic })}
                  className="px-3 py-1 rounded-full bg-white/10 hover:bg-[#E6C677]/30 border border-[#E6C677]/30 text-[11px] text-[#F3D992] cursor-pointer transition-colors"
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>

          {/* Filtered Built-in Stories Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {STORIES_DATA.filter((st) => {
              const q = storySearch.trim();
              if (!q) return true;
              return (
                st.title.includes(q) ||
                st.summary.includes(q) ||
                st.categoryLabel.includes(q)
              );
            }).map((st) => (
              <div
                key={st.id}
                className="p-5 rounded-2xl bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 text-right space-y-3 flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() => setSelectedStory(st)}
                  className="text-right space-y-1.5 cursor-pointer w-full"
                >
                  <p className="text-xs text-[#8A6721] dark:text-[#E6C677]">{st.categoryLabel} · {st.source}</p>
                  <h2 className="text-lg font-display font-bold">{st.title}</h2>
                  <p className="text-xs sm:text-sm text-[#4A5E56] dark:text-[#A3B6AE] leading-6">{st.summary}</p>
                </button>
                <div className="flex items-center gap-2 pt-2 border-t border-[#0B2442]/8 dark:border-white/8">
                  <button
                    type="button"
                    onClick={() => setNarrating({ existingStory: st })}
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-[#0B2442] text-[#F3D992] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[#061527]"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>استمع تلقائيًا كلمة بكلمة</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedStory(st)}
                    className="min-h-[38px] px-3 rounded-xl border border-[#0B2442]/20 dark:border-white/20 text-xs font-medium cursor-pointer"
                  >
                    قراءة
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'situation' && (
        <div className="max-w-3xl mx-auto rounded-3xl p-5 sm:p-7 bg-gradient-to-br from-[#071A31] via-[#0B2442] to-[#071A31] border border-[#E6C677]/45 text-white space-y-5 shadow-lg">
          <div className="flex items-start gap-3">
            <span className="w-11 h-11 rounded-2xl bg-[#E6C677]/20 border border-[#E6C677]/50 flex items-center justify-center shrink-0">
              <PenLine className="w-5 h-5 text-[#F3D992]" />
            </span>
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-display font-bold text-[#F3D992]">
                احكي موقف حصل معاك النهاردة
              </h2>
              <p className="text-xs sm:text-sm text-white/80 leading-6">
                اكتب الموقف أو الشعور اللي مريت بيه، وسنحوّله فورًا إلى قصة هادئة ومعبرة أو موقف موثق يُقرأ تلقائيًا كلمةً بكلمة ويُختم بكلمة «النهاية» مع عبرة تريح قلبك.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!situationInput.trim()) return;
              setNarrating({ situationText: situationInput.trim() });
            }}
            className="space-y-3"
          >
            <textarea
              rows={4}
              value={situationInput}
              onChange={(e) => setSituationInput(e.target.value)}
              placeholder="مثال: حصل معايا النهاردة موقف ضايقني في الشغل وحسيت إني مش عارف أتصرف صح..."
              className="w-full rounded-2xl bg-[#FBF8EF] text-[#172822] p-4 text-sm sm:text-base leading-7 focus:outline-none focus:ring-2 focus:ring-[#F3D992]"
            />
            <button
              type="submit"
              disabled={!situationInput.trim()}
              className="w-full min-h-[48px] px-6 rounded-xl bg-gradient-to-l from-[#F3D992] to-[#E6C677] text-[#061527] font-bold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55 hover:brightness-105"
            >
              <Sparkles className="w-4 h-4" />
              <span>اصنع القصة واقرأها لي فورًا</span>
            </button>
          </form>

          <div className="space-y-2 pt-2 border-t border-white/15">
            <p className="text-xs text-[#E6C677]">أفكار سريعة للتجربة:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {QUICK_SITUATION_IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setNarrating({ situationText: idea })}
                  className="p-3 rounded-xl bg-white/8 hover:bg-[#E6C677]/25 border border-[#E6C677]/25 text-right text-xs leading-5 text-[#F3D992] cursor-pointer transition-colors"
                >
                  {idea}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'surahs' && (
        <div className="space-y-3">
          <input
            type="text"
            value={surahQuery}
            onChange={(e) => setSurahQuery(e.target.value)}
            placeholder="ابحث عن السورة..."
            className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] px-4 py-2.5 text-sm"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {SURAHS.filter((s) => s.name.includes(surahQuery) || String(s.number).includes(surahQuery)).map((s) => (
              <button
                key={s.number}
                type="button"
                onClick={() => openSurahStory(s)}
                className="p-4 rounded-xl bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 text-right flex items-center justify-between hover:border-[#0B2442]/40 cursor-pointer"
              >
                <div>
                  <p className="text-sm font-bold">{s.number}. سورة {s.name}</p>
                  <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                    {s.revelationType === 'Meccan' ? 'مكية' : 'مدنية'} · {s.ayahCount} آية
                  </p>
                </div>
                <span className="text-xs text-[#0B2442] dark:text-[#E6C677]">قصة السورة</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// Islamic Encyclopedia View
export function EncyclopediaView({ onBack }: { onBack: () => void }) {
  const [selected, setSelected] = useState<EncyclopediaTopic | null>(null);
  const [query, setQuery] = useState('');

  if (selected) {
    return (
      <div className="space-y-5 pb-10 max-w-3xl mx-auto">
        <PageHeader
          title={selected.title}
          subtitle="الموسوعة الإسلامية الموثقة"
          onBack={() => setSelected(null)}
          rightSlot={<TTSButton text={`${selected.title}. ${selected.summary}. ${selected.sections.map((s) => `${s.heading}: ${s.body}`).join('. ')}`} />}
        />
        <div className="rounded-2xl p-6 bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 space-y-5 text-sm leading-8">
          <p className="text-base font-medium text-[#1E352C] dark:text-[#E5ECE9]">{selected.summary}</p>
          {selected.sections.map((sec, idx) => (
            <div key={idx} className="space-y-1">
              <h3 className="text-lg font-display font-bold text-[#0B2442] dark:text-[#E6C677]">
                {sec.heading}
              </h3>
              <p>{sec.body}</p>
            </div>
          ))}
          <div className="pt-3 border-t border-[#0B2442]/10 dark:border-white/10">
            <h4 className="text-xs font-bold text-[#8A6721] dark:text-[#E6C677] mb-1">المراجع</h4>
            <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
              {selected.references.join(' · ')}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const filtered = ENCYCLOPEDIA_TOPICS.filter((topic) => {
    const q = query.trim();
    if (!q) return true;
    return (
      topic.title.includes(q) ||
      topic.summary.includes(q) ||
      topic.sections.some((s) => s.heading.includes(q) || s.body.includes(q))
    );
  });

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="الموسوعة الإسلامية"
        subtitle={`${ENCYCLOPEDIA_TOPICS.length} محورًا علميًا جاهزًا وموثقًا بالمراجع`}
        onBack={onBack}
      />
      <div className="relative">
        <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#5B6F67]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="ابحث داخل الموسوعة الإسلامية..."
          className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] pr-10 pl-4 py-2.5 text-sm"
        />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {filtered.map((topic) => (
          <button
            key={topic.id}
            type="button"
            onClick={() => setSelected(topic)}
            className="p-5 rounded-2xl bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 text-right hover:border-[#0B2442]/40 cursor-pointer space-y-1.5"
          >
            <h2 className="text-base font-display font-bold">{topic.title}</h2>
            <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] leading-6 line-clamp-2">{topic.summary}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
