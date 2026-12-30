import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BatteryCharging,
  Bell,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Download,
  ExternalLink,
  Mic,
  Moon,
  MousePointerClick,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Volume2,
  Wifi,
} from 'lucide-react';
import { CITIES, getCityById } from '../data/cities';
import { ENCYCLOPEDIA_TOPICS, STORIES_DATA, TAJWEED_LESSONS } from '../data/contentData';
import { DUAS_LIST } from '../data/duasData';
import { HADITH_LIST } from '../data/hadithData';
import { RECITERS, SURAHS } from '../data/quranMeta';
import { WORSHIP_GUIDES } from '../data/worshipData';
import {
  AiServerHealth,
  AndroidPermissionHealth,
  checkAiServerHealth,
  ensureNativeNotificationReady,
  getAndroidPermissionHealth,
  isNativeNotificationsAvailable,
  openAndroidAppSettings,
  openAndroidAutostartSettings,
  openAndroidBatterySettings,
  openAndroidExactAlarmSettings,
  openAndroidNotificationSettings,
  requestMicrophonePermissionSafe,
} from '../services/nativeNotifications';
import { formatBytes, removeDownloadedAudio, storage } from '../services/storage';
import {
  AppScreen,
  BookmarkItem,
  DownloadedSurah,
  KhatmaPlan,
  UserSettings,
} from '../types/app';
import { PageHeader, PWAInstallButton } from './CommonUI';

// 1. Global Search View (searches across every section in the app!)
export function GlobalSearchView({
  onNavigate,
  onOpenMushafPage,
  onBack,
}: {
  onNavigate: (s: AppScreen) => void;
  onOpenMushafPage: (p: number) => void;
  onBack: () => void;
}) {
  const [q, setQ] = useState('');
  const term = q.trim();

  const surahHits = term ? SURAHS.filter((s) => s.name.includes(term)).slice(0, 6) : [];
  const hadithHits = term
    ? HADITH_LIST.filter((h) => h.text.includes(term) || h.explanation.includes(term)).slice(0, 5)
    : [];
  const duaHits = term
    ? DUAS_LIST.filter((d) => d.text.includes(term) || d.meaning.includes(term)).slice(0, 5)
    : [];
  const storyHits = term
    ? STORIES_DATA.filter((s) => s.title.includes(term) || s.summary.includes(term)).slice(0, 4)
    : [];
  const encHits = term
    ? ENCYCLOPEDIA_TOPICS.filter((e) => e.title.includes(term) || e.summary.includes(term)).slice(0, 4)
    : [];
  const tajweedHits = term
    ? TAJWEED_LESSONS.filter((t) => t.title.includes(term) || t.summary.includes(term)).slice(0, 4)
    : [];
  const worshipHits = term
    ? WORSHIP_GUIDES.filter((w) => w.title.includes(term) || w.whatIsIt.includes(term)).slice(0, 4)
    : [];
  const reciterHits = term
    ? RECITERS.filter((r) => r.name.includes(term)).slice(0, 4)
    : [];

  const total =
    surahHits.length +
    hadithHits.length +
    duaHits.length +
    storyHits.length +
    encHits.length +
    tajweedHits.length +
    worshipHits.length +
    reciterHits.length;

  return (
    <div className="space-y-5 pb-10 max-w-3xl mx-auto">
      <PageHeader title="البحث الشامل" subtitle="ابحث في القرآن، الحديث، الأدعية، القصص، الموسوعة، التجويد، والقراء" onBack={onBack} />

      <div className="relative">
        <Search className="w-5 h-5 absolute right-3.5 top-1/2 -translate-y-1/2 opacity-50" />
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="مثال: البقرة، الصبر، الوضوء، المنشاوي، النون الساكنة..."
          className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] pr-11 pl-4 py-3 text-sm"
          autoFocus
        />
      </div>

      {!term ? (
        <p className="text-sm text-center text-[#5B6F67] dark:text-[#9CB0A7] py-10">
          ابدأ بالكتابة للبحث الفوري في جميع أقسام التطبيق.
        </p>
      ) : total === 0 ? (
        <p className="text-sm text-center text-[#5B6F67] dark:text-[#9CB0A7] py-10">
          لم يُعثر على نتائج مطابقة لـ «{term}».
        </p>
      ) : (
        <div className="space-y-4">
          {surahHits.length > 0 && (
            <ResultGroup title="سور القرآن الكريم">
              {surahHits.map((s) => (
                <button key={s.number} type="button" onClick={() => onOpenMushafPage(s.startPage)} className="w-full text-right p-3 rounded-xl hover:bg-[#0B2442]/5 flex justify-between cursor-pointer">
                  <span className="font-semibold">سورة {s.name}</span>
                  <span className="text-xs opacity-65">ص {s.startPage}</span>
                </button>
              ))}
            </ResultGroup>
          )}
          {reciterHits.length > 0 && (
            <ResultGroup title="القراء والتلاوات">
              {reciterHits.map((r) => (
                <button key={r.id} type="button" onClick={() => onNavigate('quran-listen')} className="w-full text-right p-3 rounded-xl hover:bg-[#0B2442]/5 cursor-pointer">
                  {r.name} · {r.regionLabel}
                </button>
              ))}
            </ResultGroup>
          )}
          {hadithHits.length > 0 && (
            <ResultGroup title="الأحاديث النبوية">
              {hadithHits.map((h) => (
                <button key={h.id} type="button" onClick={() => onNavigate('hadith')} className="w-full text-right p-3 rounded-xl hover:bg-[#0B2442]/5 cursor-pointer">
                  <p className="text-sm line-clamp-2">{h.text}</p>
                  <p className="text-xs opacity-65 mt-0.5">{h.source} · {h.grade}</p>
                </button>
              ))}
            </ResultGroup>
          )}
          {duaHits.length > 0 && (
            <ResultGroup title="الأذكار والأدعية">
              {duaHits.map((d) => (
                <button key={d.id} type="button" onClick={() => onNavigate('azkar')} className="w-full text-right p-3 rounded-xl hover:bg-[#0B2442]/5 cursor-pointer">
                  <p className="text-sm line-clamp-2">{d.text}</p>
                  <p className="text-xs opacity-65 mt-0.5">{d.source}</p>
                </button>
              ))}
            </ResultGroup>
          )}
          {worshipHits.length > 0 && (
            <ResultGroup title="الصلاة والعبادات">
              {worshipHits.map((w) => (
                <button key={w.id} type="button" onClick={() => onNavigate('learn-prayer')} className="w-full text-right p-3 rounded-xl hover:bg-[#0B2442]/5 cursor-pointer">
                  {w.title}
                </button>
              ))}
            </ResultGroup>
          )}
          {tajweedHits.length > 0 && (
            <ResultGroup title="دروس التجويد">
              {tajweedHits.map((t) => (
                <button key={t.id} type="button" onClick={() => onNavigate('tajweed')} className="w-full text-right p-3 rounded-xl hover:bg-[#0B2442]/5 cursor-pointer">
                  {t.title}
                </button>
              ))}
            </ResultGroup>
          )}
          {storyHits.length > 0 && (
            <ResultGroup title="القصص الإسلامية">
              {storyHits.map((st) => (
                <button key={st.id} type="button" onClick={() => onNavigate('stories')} className="w-full text-right p-3 rounded-xl hover:bg-[#0B2442]/5 cursor-pointer">
                  {st.title}
                </button>
              ))}
            </ResultGroup>
          )}
          {encHits.length > 0 && (
            <ResultGroup title="الموسوعة الإسلامية">
              {encHits.map((e) => (
                <button key={e.id} type="button" onClick={() => onNavigate('encyclopedia')} className="w-full text-right p-3 rounded-xl hover:bg-[#0B2442]/5 cursor-pointer">
                  {e.title}
                </button>
              ))}
            </ResultGroup>
          )}
        </div>
      )}
    </div>
  );
}

function ResultGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl p-4 bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 space-y-1">
      <h3 className="text-xs font-bold text-[#8A6721] dark:text-[#E6C677] px-2 pb-1">{title}</h3>
      <div className="divide-y divide-[#0B2442]/8 dark:divide-white/8">{children}</div>
    </div>
  );
}

// 2. Account / My Space View (حسابي — local only, no forced external account!)
export function AccountView({
  settings,
  khatma,
  bookmarks,
  onDeleteBookmark,
  onNavigate,
  onOpenMushafPage,
  onExit,
}: {
  settings: UserSettings;
  khatma: KhatmaPlan | null;
  bookmarks: BookmarkItem[];
  onDeleteBookmark: (id: string) => void;
  onNavigate: (s: AppScreen) => void;
  onOpenMushafPage: (p: number) => void;
  onExit?: () => void;
}) {
  const city = getCityById(settings.cityId);
  const [downloads, setDownloads] = useState<DownloadedSurah[]>(() => storage.getDownloads());

  return (
    <div className="space-y-5 pb-10">
      <PageHeader
        title="حسابي"
        subtitle="بياناتك ومفضلتك وتنزيلاتك محفوظة محليًا على جهازك دون حساب إجباري"
        onExit={onExit}
        rightSlot={
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="min-h-[42px] px-3.5 rounded-xl border border-[#0B2442]/20 dark:border-white/20 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            <span>الإعدادات</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl p-5 bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 space-y-2">
          <h2 className="text-xl font-display font-bold">
            {settings.name || 'مستخدم الدين الإسلامي'}
          </h2>
          <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
            المدينة: {settings.useGps ? 'موقعك (GPS)' : `${city.city}، ${city.country}`}
          </p>
          <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
            آخر موضع قراءة: صفحة {settings.lastMushafPage} · {khatma ? `ختمة ${khatma.totalDays} يومًا` : 'لا توجد ختمة نشطة'}
          </p>
        </div>

        {/* Quick App Access Card */}
        <div className="rounded-2xl p-5 bg-[#EDF1F7] dark:bg-[#172A22] border border-[#E6C677]/40 space-y-3">
          <div className="flex items-center gap-2 text-[#0B2442] dark:text-[#E6C677]">
            <Smartphone className="w-5 h-5" />
            <h2 className="text-base font-display font-bold">تطبيق الدين الإسلامي</h2>
          </div>
          <p className="text-xs text-[#3C5149] dark:text-[#C5D6CF] leading-6">
            اضبط الإشعارات والبطارية والتشغيل التلقائي من الإعدادات ليصلك الأذان وتكرار الذكر بدقة على هاتفك.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="px-3.5 py-2 rounded-xl border border-[#0B2442]/25 dark:border-white/25 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
              <span>مراجعة إعدادات الهاتف</span>
            </button>
          </div>
        </div>
      </div>

      {/* Saved Bookmarks */}
      <div className="rounded-2xl p-5 bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 space-y-3">
        <h3 className="text-base font-display font-bold flex items-center gap-2">
          <Bookmark className="w-4 h-4 text-[#E6C677]" />
          <span>المحتوى المحفوظ والمفضلة ({bookmarks.length})</span>
        </h3>
        {bookmarks.length === 0 ? (
          <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
            لم تحفظ أي آية أو حديث أو دعاء بعد. اضغط على أيقونة الحفظ في أي قسم لإضافته هنا.
          </p>
        ) : (
          <div className="divide-y divide-[#0B2442]/8 dark:divide-white/8">
            {bookmarks.map((b) => (
              <div key={b.id} className="py-3 flex items-start justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    if (b.type === 'ayah' && typeof b.meta?.page === 'number') {
                      onOpenMushafPage(b.meta.page);
                    }
                  }}
                  className="text-right space-y-1 cursor-pointer flex-1"
                >
                  <p className="text-xs text-[#8A6721] dark:text-[#E6C677]">{b.title} · {b.source}</p>
                  <p className="text-sm font-display leading-7 line-clamp-2">{b.text}</p>
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteBookmark(b.id)}
                  className="p-2 text-red-600 cursor-pointer"
                  aria-label="إزالة من المفضلة"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Downloaded Audio Files */}
      <div className="rounded-2xl p-5 bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 space-y-3">
        <h3 className="text-base font-display font-bold">التلاوات المحمّلة ({downloads.length})</h3>
        {downloads.length === 0 ? (
          <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
            لا توجد تلاوات محمّلة بعد. افتح قسم الاستماع لتنزيل أي سورة للعمل دون إنترنت.
          </p>
        ) : (
          <div className="divide-y divide-[#0B2442]/8 dark:divide-white/8">
            {downloads.map((d) => (
              <div key={d.key} className="py-2.5 flex items-center justify-between text-sm">
                <div>
                  <p className="font-semibold">سورة {d.surahName}</p>
                  <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                    {d.reciterName} · {formatBytes(d.sizeBytes)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await removeDownloadedAudio(d.key, d.url);
                    setDownloads(storage.getDownloads());
                  }}
                  className="p-2 text-red-600 cursor-pointer"
                  aria-label="حذف"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

const REMINDER_PRESET_PHRASES = [
  'اللهم صلِّ على سيّدنا محمد',
  'اللهم صلِّ وسلّم على سيّدنا محمد',
  'سبحان الله وبحمده',
  'سبحان الله',
  'الحمد لله',
  'الله أكبر',
  'أستغفر الله',
  'لا حول ولا قوة إلا بالله العلي العظيم',
];

const REMINDER_INTERVALS = [5, 10, 15, 30, 60, 120];
const REMINDER_REPEATS = [1, 3, 5, 7];

// 3. Settings View (all requested setting sections + periodic Salawat/Dhikr reminder)
export function SettingsView({
  settings,
  onUpdateSettings,
  onReplayOnboarding,
  onReplayTour,
  onPreviewDhikrReminder,
  onBack,
  onOpenAndroid,
}: {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onReplayOnboarding: () => void;
  onReplayTour?: () => void;
  onPreviewDhikrReminder?: () => void;
  onBack: () => void;
  onOpenAndroid: () => void;
}) {
  const [cacheMsg, setCacheMsg] = useState('');
  const storageUsed = formatBytes(storage.estimateStorageBytes());
  const selectedPhrases = settings.dhikrReminderPhrases || [REMINDER_PRESET_PHRASES[0]];

  const toggleReminderPhrase = (phrase: string) => {
    const exists = selectedPhrases.includes(phrase);
    if (exists && selectedPhrases.length === 1 && !settings.dhikrReminderCustomPhrase?.trim()) {
      return; // keep at least one active phrase
    }
    const next = exists
      ? selectedPhrases.filter((p) => p !== phrase)
      : [...selectedPhrases, phrase];
    onUpdateSettings({ dhikrReminderPhrases: next });
  };

  return (
    <div className="space-y-5 pb-10 max-w-3xl mx-auto">
      <PageHeader title="الإعدادات" subtitle="تخصيص كامل لتطبيق الدين الإسلامي" onBack={onBack} />

      <PermissionsHealthCard
        onNotificationsVerified={(ok) => onUpdateSettings({ notificationsEnabled: ok })}
      />

      <div className="rounded-2xl bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 divide-y divide-[#0B2442]/10 dark:divide-white/10">
        {/* Profile: Name, Age & Gender */}
        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-bold block">الاسم (يستخدمه التطبيق لمناداتك)</label>
            <input
              type="text"
              value={settings.name}
              onChange={(e) => onUpdateSettings({ name: e.target.value })}
              placeholder="اكتب اسمك..."
              className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-transparent px-3.5 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-bold block">السن</label>
              <input
                type="number"
                min={5}
                max={110}
                value={settings.age ?? ''}
                onChange={(e) =>
                  onUpdateSettings({
                    age: e.target.value === '' ? null : Math.max(5, Math.min(110, Number(e.target.value))),
                  })
                }
                placeholder="مثال: 20"
                className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-transparent px-3.5 py-2 text-sm tabular-nums"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-bold block">النوع</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ gender: 'male' })}
                  className={`py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    settings.gender === 'male'
                      ? 'bg-[#0B2442] text-white border-[#0B2442]'
                      : 'border-[#0B2442]/20 dark:border-white/20'
                  }`}
                >
                  ذكر
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ gender: 'female' })}
                  className={`py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
                    settings.gender === 'female'
                      ? 'bg-[#0B2442] text-white border-[#0B2442]'
                      : 'border-[#0B2442]/20 dark:border-white/20'
                  }`}
                >
                  أنثى
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* City */}
        <div className="p-5 space-y-2">
          <label className="text-sm font-bold block">المحافظة والمدينة</label>
          <select
            value={settings.cityId}
            onChange={(e) => onUpdateSettings({ cityId: e.target.value, useGps: false, gpsCoords: null })}
            className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] px-3.5 py-2.5 text-sm"
          >
            {CITIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.city} — {c.governorate} ({c.country})
              </option>
            ))}
          </select>
        </div>

        {/* Theme */}
        <div className="p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold">الوضع الليلي والنهاري</p>
            <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">مريح للعين في جميع الأوقات</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'light' })}
              className={`px-3.5 py-2 rounded-xl border text-xs flex items-center gap-1.5 cursor-pointer ${
                settings.theme === 'light' ? 'bg-[#0B2442] text-white border-[#0B2442]' : 'border-[#0B2442]/20 dark:border-white/20'
              }`}
            >
              <Sun className="w-4 h-4" />
              <span>نهاري</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ theme: 'dark' })}
              className={`px-3.5 py-2 rounded-xl border text-xs flex items-center gap-1.5 cursor-pointer ${
                settings.theme === 'dark' ? 'bg-[#E6C677] text-[#040F1E] border-[#E6C677]' : 'border-[#0B2442]/20 dark:border-white/20'
              }`}
            >
              <Moon className="w-4 h-4" />
              <span>ليلي</span>
            </button>
          </div>
        </div>

        {/* Quran Font */}
        <div className="p-5 space-y-2">
          <div className="flex justify-between text-sm">
            <span className="font-bold">حجم خط المصحف</span>
            <span className="tabular-nums">{settings.mushafFontSize}px</span>
          </div>
          <input
            type="range"
            min={20}
            max={36}
            value={settings.mushafFontSize}
            onChange={(e) => onUpdateSettings({ mushafFontSize: Number(e.target.value) })}
            className="w-full accent-[#0B2442]"
          />
        </div>

        {/* Default Reciter (Tarteel) */}
        <div className="p-5 space-y-1.5">
          <label className="text-xs font-bold block">القارئ المفضل (المصحف المرتل)</label>
          <select
            value={settings.defaultReciterId}
            onChange={(e) => onUpdateSettings({ defaultReciterId: e.target.value })}
            className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] px-3 py-2.5 text-sm"
          >
            {RECITERS.filter((r) => r.style === 'مرتل').map((r) => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        </div>

        {/* Periodic Salawat & Dhikr Voice Reminder */}
        <div className="p-5 space-y-4 bg-[#FBF8EF]/70 dark:bg-[#0D1E18]">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-display font-bold text-[#0B2442] dark:text-[#F3D992] flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#E6C677]" />
                <span>التذكير الصوتي بالصلاة على النبي ﷺ والذكر</span>
              </p>
              <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
                يُذكّرك التطبيق تلقائيًا بصوت طبيعي دافئ كل مدة تختارها، وتحدد عدد التكرارات بنفسك.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const nextEnabled = !settings.dhikrReminderEnabled;
                if (nextEnabled && 'Notification' in window && Notification.permission === 'default') {
                  try {
                    await Notification.requestPermission();
                  } catch {
                    // ignore
                  }
                }
                onUpdateSettings({ dhikrReminderEnabled: nextEnabled });
              }}
              className={`px-4 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors ${
                settings.dhikrReminderEnabled
                  ? 'bg-[#0B2442] text-[#F3D992]'
                  : 'border border-[#0B2442]/20 dark:border-white/20'
              }`}
            >
              {settings.dhikrReminderEnabled ? 'مفعّل ✓' : 'إيقاف'}
            </button>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold">اختر الأذكار التي يذكّرك بها (يمكن اختيار أكثر من ذكر):</p>
            <div className="flex flex-wrap gap-2">
              {REMINDER_PRESET_PHRASES.map((phrase) => {
                const active = selectedPhrases.includes(phrase);
                return (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => toggleReminderPhrase(phrase)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0B2442] text-[#F3D992] border-[#0B2442]'
                        : 'bg-white dark:bg-[#071A31] border-[#0B2442]/20 dark:border-white/15'
                    }`}
                  >
                    {phrase}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={settings.dhikrReminderCustomPhrase || ''}
              onChange={(e) => onUpdateSettings({ dhikrReminderCustomPhrase: e.target.value })}
              placeholder="أو أضف صيغة ذكر خاصة بك هنا..."
              className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] px-3.5 py-2 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold">كل كم دقيقة؟</p>
              <div className="flex flex-wrap gap-1.5">
                {REMINDER_INTERVALS.map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => onUpdateSettings({ dhikrReminderIntervalMin: min })}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold tabular-nums border cursor-pointer ${
                      (settings.dhikrReminderIntervalMin || 15) === min
                        ? 'bg-[#E6C677] text-[#061527] border-[#E6C677]'
                        : 'bg-white dark:bg-[#071A31] border-[#0B2442]/20 dark:border-white/15'
                    }`}
                  >
                    {min >= 60 ? `${min / 60} س` : `${min} د`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-semibold">عدد التكرارات في كل مرة:</p>
              <div className="flex flex-wrap gap-1.5">
                {REMINDER_REPEATS.map((rep) => (
                  <button
                    key={rep}
                    type="button"
                    onClick={() => onUpdateSettings({ dhikrReminderRepeats: rep })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold tabular-nums border cursor-pointer ${
                      (settings.dhikrReminderRepeats || 3) === rep
                        ? 'bg-[#E6C677] text-[#061527] border-[#E6C677]'
                        : 'bg-white dark:bg-[#071A31] border-[#0B2442]/20 dark:border-white/15'
                    }`}
                  >
                    {rep}×
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#0B2442]/10 dark:border-white/10">
            <label className="space-y-1 block">
              <span className="text-xs font-semibold">يبدأ التذكير من الساعة:</span>
              <input
                type="time"
                value={settings.dhikrStartTime || '07:00'}
                onChange={(e) => onUpdateSettings({ dhikrStartTime: e.target.value })}
                className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] px-3 py-2 text-xs font-bold tabular-nums"
              />
            </label>
            <label className="space-y-1 block">
              <span className="text-xs font-semibold">يتوقف التذكير الساعة:</span>
              <input
                type="time"
                value={settings.dhikrEndTime || '23:00'}
                onChange={(e) => onUpdateSettings({ dhikrEndTime: e.target.value })}
                className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] px-3 py-2 text-xs font-bold tabular-nums"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold">صوت الذكر مع الإشعار</p>
              <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
                يمكنك إيقاف الصوت ليصلك إشعار صامت خفيف فقط.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onUpdateSettings({ dhikrSoundEnabled: settings.dhikrSoundEnabled === false })}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold shrink-0 cursor-pointer ${
                settings.dhikrSoundEnabled !== false
                  ? 'bg-[#0B2442] text-[#F3D992]'
                  : 'border border-[#0B2442]/20 dark:border-white/20'
              }`}
            >
              {settings.dhikrSoundEnabled !== false ? 'صوت + إشعار' : 'إشعار صامت'}
            </button>
          </div>

          {onPreviewDhikrReminder && (
            <button
              type="button"
              onClick={onPreviewDhikrReminder}
              className="min-h-[42px] px-4 rounded-xl bg-gradient-to-l from-[#0B2442] to-[#10325A] text-[#F3D992] border border-[#E6C677]/50 text-xs font-bold flex items-center gap-2 cursor-pointer hover:brightness-110"
            >
              <Volume2 className="w-4 h-4" />
              <span>جرّب التذكير الصوتي الآن</span>
            </button>
          )}
        </div>

        {/* Full Individual Notification Controls */}
        <div className="p-5 space-y-3">
          <div className="space-y-0.5">
            <p className="text-sm font-display font-bold flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#C8A24D] dark:text-[#F3D992]" />
              <span>التحكم الكامل في جميع الإشعارات والأشرطة المثبتة</span>
            </p>
            <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">
              تحكم مستقل في كل تنبيه وشريط ثابت في أعلى الشاشة حسب راحتك.
            </p>
          </div>

          <div className="divide-y divide-[#0B2442]/8 dark:divide-white/8 text-xs">
            {(
              [
                {
                  key: 'notificationsEnabled',
                  label: 'إشعارات الأذان ومواقيت الصلاة',
                  desc: 'تشغيل الأذان الأصلي في وقت كل صلاة مفعّلة حتى عند إغلاق التطبيق.',
                  val: Boolean(settings.notificationsEnabled),
                  toggle: () => onUpdateSettings({ notificationsEnabled: !settings.notificationsEnabled }),
                },
                {
                  key: 'adhanAnnouncementEnabled',
                  label: 'النداء الصوتي قبل الأذان',
                  desc: 'ينطق «حان الآن موعد أذان صلاة...» ثم يبدأ الأذان الكامل مباشرة.',
                  val: settings.adhanAnnouncementEnabled !== false,
                  toggle: () =>
                    onUpdateSettings({
                      adhanAnnouncementEnabled: settings.adhanAnnouncementEnabled === false,
                    }),
                },
                {
                  key: 'pinnedPrayerBarEnabled',
                  label: 'شريط الصلاة القادمة المثبت',
                  desc: 'إشعار دائم خفيف وصامت في أعلى الهاتف يعرض الصلاة القادمة ووقتها.',
                  val: settings.pinnedPrayerBarEnabled !== false,
                  toggle: () =>
                    onUpdateSettings({
                      pinnedPrayerBarEnabled: settings.pinnedPrayerBarEnabled === false,
                    }),
                },
                {
                  key: 'pinnedDhikrBarEnabled',
                  label: 'شريط الذكر الثابت (اختياري)',
                  desc: 'يُظهر ذكرًا مختارًا بشكل هادئ وصامت في شريط الإشعارات العلوي.',
                  val: Boolean(settings.pinnedDhikrBarEnabled),
                  toggle: () =>
                    onUpdateSettings({
                      pinnedDhikrBarEnabled: !settings.pinnedDhikrBarEnabled,
                    }),
                },
                {
                  key: 'tajweedReminderEnabled',
                  label: 'تذكير درس التجويد اليومي',
                  desc: `تنبيه يومي الساعة ${settings.tajweedReminderTime || '18:00'} لمراجعة درس التجويد.`,
                  val: Boolean(settings.tajweedReminderEnabled),
                  toggle: () =>
                    onUpdateSettings({
                      tajweedReminderEnabled: !settings.tajweedReminderEnabled,
                    }),
                },
                {
                  key: 'vibrationEnabled',
                  label: 'اهتزاز الهاتف عند التذكير والمواعيد',
                  desc: 'تفعيل أو إيقاف اهتزاز الهاتف مع تنبيهات الأذان وتكرار الذكر.',
                  val: settings.vibrationEnabled !== false,
                  toggle: () =>
                    onUpdateSettings({
                      vibrationEnabled: settings.vibrationEnabled === false,
                    }),
                },
                {
                  key: 'khatmaReminderEnabled',
                  label: 'تذكير ورد الختمة اليومي',
                  desc: 'تنبيه يومي بقراءة وردك في خطة ختمة القرآن المفعّلة.',
                  val: settings.khatmaReminderEnabled !== false,
                  toggle: () =>
                    onUpdateSettings({
                      khatmaReminderEnabled: settings.khatmaReminderEnabled === false,
                    }),
                },
              ] as const
            ).map((row) => (
              <div key={row.key} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-[#0B2442] dark:text-white">{row.label}</p>
                  <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7] leading-5">{row.desc}</p>
                </div>
                <button
                  type="button"
                  onClick={row.toggle}
                  className={`px-3.5 py-1.5 rounded-xl font-bold shrink-0 cursor-pointer transition-colors ${
                    row.val
                      ? 'bg-[#0B2442] text-[#F3D992] border border-[#E6C677]/50'
                      : 'border border-[#0B2442]/20 dark:border-white/20 text-[#5B6F67] dark:text-[#9CB0A7]'
                  }`}
                >
                  {row.val ? 'مفعّل' : 'موقوف'}
                </button>
              </div>
            ))}
          </div>

          {settings.tajweedReminderEnabled && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs font-semibold">وقت تذكير التجويد اليومي:</span>
              <input
                type="time"
                value={settings.tajweedReminderTime || '18:00'}
                onChange={(e) => onUpdateSettings({ tajweedReminderTime: e.target.value })}
                className="rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#040F1E] px-3 py-1.5 text-xs font-bold tabular-nums"
              />
            </div>
          )}

          <p className="text-[11px] text-[#6A5A2F] dark:text-[#D9C082] bg-[#FBF8EF] dark:bg-white/5 border border-[#E6C677]/30 rounded-xl px-3 py-2 leading-5">
            ملاحظة: تعمل المنبهات والأشرطة المثبتة حتى عند إغلاق التطبيق أو سحبه من الخلفية وبعد إعادة تشغيل الهاتف، إلا أن مسح بيانات التطبيق أو إزالة تثبيته يوقف جميع الخدمات ويعيد الإعدادات.
          </p>
        </div>

        {/* Wi-Fi only & Notifications */}
        <div className="p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold">التنزيل عبر Wi-Fi فقط</p>
            <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">التحكم في استهلاك باقة الإنترنت</p>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ wifiOnlyDownload: !settings.wifiOnlyDownload })}
            className={`px-4 py-2 rounded-xl text-xs font-medium cursor-pointer ${
              settings.wifiOnlyDownload ? 'bg-[#0B2442] text-white' : 'border border-[#0B2442]/20 dark:border-white/20'
            }`}
          >
            {settings.wifiOnlyDownload ? 'مفعّل' : 'متوقف'}
          </button>
        </div>

        {/* Storage & Cache */}
        <div className="p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-bold">إدارة الذاكرة المؤقتة والمساحة</p>
            <p className="text-xs text-[#5B6F67] dark:text-[#9CB0A7]">المساحة المستخدمة للبيانات المحلية: {storageUsed}</p>
            {cacheMsg && <p className="text-xs text-emerald-700 dark:text-emerald-400 mt-1">{cacheMsg}</p>}
          </div>
          <button
            type="button"
            onClick={() => {
              storage.clearCaches();
              setCacheMsg('تم مسح صفحات الذاكرة المؤقتة بنجاح.');
            }}
            className="px-3.5 py-2 rounded-xl border border-[#0B2442]/20 dark:border-white/20 text-xs cursor-pointer"
          >
            تفريغ الذاكرة المؤقتة
          </button>
        </div>

        {/* Tour Replay & Setup Reset */}
        <div className="p-5 space-y-2.5">
          {onReplayTour && (
            <button
              type="button"
              onClick={onReplayTour}
              className="w-full py-2.5 flex items-center justify-between text-sm font-medium cursor-pointer border-t border-[#0B2442]/8 dark:border-white/8"
            >
              <span className="flex items-center gap-2">
                <MousePointerClick className="w-4 h-4 text-[#0B2442] dark:text-[#E6C677]" />
                إعادة الدليل التعليمي التفاعلي (الأسهم)
              </span>
              <ChevronLeft className="w-4 h-4 opacity-60" />
            </button>
          )}
          <button
            type="button"
            onClick={onReplayOnboarding}
            className="w-full py-2.5 flex items-center justify-between text-sm font-medium cursor-pointer border-t border-[#0B2442]/8 dark:border-white/8"
          >
            <span className="flex items-center gap-2">
              <RotateCcw className="w-4 h-4" />
              إعادة الجولة الإرشادية وبداية الاستخدام
            </span>
            <ChevronLeft className="w-4 h-4 opacity-60" />
          </button>
        </div>

        {/* Privacy & Help */}
        <div className="p-5 space-y-2 text-xs text-[#5B6F67] dark:text-[#9CB0A7] leading-6">
          <p><strong>الخصوصية:</strong> تُحفظ إعداداتك وختمتك ومفضلتك وسجل محادثاتك محليًا على جهازك فقط. لا يتطلب التطبيق تسجيل حساب خارجي أو إرسال موقعك إلا عند موافقتك الصريحة على استخدام GPS.</p>
          <p><strong>المساعدة والمصادر:</strong> النص القرآني والتفسير عبر AlQuran Cloud، التلاوات والإذاعات المباشرة عبر MP3Quran، مواقيت الصلاة عبر Aladhan (الهيئة المصرية العامة للمساحة) مع حساب فلكي محلي دون إنترنت.</p>
        </div>
      </div>
    </div>
  );
}

function PermissionsHealthCard({
  onNotificationsVerified,
}: {
  onNotificationsVerified: (ok: boolean) => void;
}) {
  const [perm, setPerm] = useState<AndroidPermissionHealth | null>(null);
  const [ai, setAi] = useState<AiServerHealth | null>(null);
  const [checking, setChecking] = useState(false);
  const [hint, setHint] = useState('');
  const notifyRef = React.useRef(onNotificationsVerified);
  notifyRef.current = onNotificationsVerified;
  const lastNotifRef = React.useRef<boolean | null>(null);

  const runCheck = useCallback(async () => {
    setChecking(true);
    try {
      const [p, s] = await Promise.all([
        getAndroidPermissionHealth(),
        checkAiServerHealth(),
      ]);
      setPerm(p);
      setAi(s);
      if (lastNotifRef.current !== p.notificationsEnabled) {
        lastNotifRef.current = p.notificationsEnabled;
        notifyRef.current(p.notificationsEnabled);
      }
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void runCheck();
    const onReturn = () => {
      if (document.visibilityState === 'visible') {
        void runCheck();
      }
    };
    const onFocus = () => {
      void runCheck();
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onFocus);
    };
  }, [runCheck]);

  const fixNotifications = async () => {
    setHint('');
    let ok = false;
    if (isNativeNotificationsAvailable()) {
      ok = await ensureNativeNotificationReady();
    } else if ('Notification' in window && Notification.permission === 'default') {
      try {
        const res = await Notification.requestPermission();
        ok = res === 'granted';
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      if (openAndroidNotificationSettings() || openAndroidAppSettings()) {
        setHint('تم فتح إعدادات إشعارات التطبيق — فعّل السماح بالإشعارات ثم ارجع للتطبيق.');
      } else {
        setHint('افتح أيقونة القفل في المتصفح ← الإشعارات ← سماح، ثم اضغط إعادة الفحص.');
      }
    }
    await runCheck();
  };

  const fixMic = async () => {
    setHint('');
    const result = await requestMicrophonePermissionSafe();
    if (result !== 'granted') {
      if (openAndroidAppSettings()) {
        setHint('تم فتح إعدادات التطبيق — ادخل على «الأذونات» ← «الميكروفون» واختر السماح.');
      } else {
        setHint('اسمح باستخدام الميكروفون من إعدادات المتصفح لتفعيل التسميع وتقييم الحفظ.');
      }
    }
    await runCheck();
  };

  const fixExactAlarms = () => {
    setHint('');
    if (openAndroidExactAlarmSettings() || openAndroidAppSettings()) {
      setHint('فعّل «التنبيهات والتذكيرات / المنبهات الدقيقة» ليصدر الأذان في الثانية المحددة.');
    }
  };

  const fixBattery = () => {
    setHint('');
    if (openAndroidBatterySettings() || openAndroidAppSettings()) {
      setHint('اختر «الدين الإسلامي» واضبطه على «غير مقيّد» لضمان عمل الأذان والتطبيق مغلق.');
    }
  };

  const fixAutostart = () => {
    setHint('');
    if (openAndroidAutostartSettings() || openAndroidAppSettings()) {
      setHint('فعّل «التشغيل التلقائي» أو «السماح بالعمل في الخلفية» لتطبيق «الدين الإسلامي» (قد يختلف الاسم حسب هاتفك: شاومي وHyperOS، سامسونج، هواوي، أوبو، ريلمي، فيفو، وغيرها) ليعمل الأذان والتكرار دائمًا.');
    }
  };

  const rows: Array<{
    id: string;
    label: string;
    ok: boolean;
    detail: string;
    icon: React.ComponentType<{ className?: string }>;
    actionLabel?: string;
    onAction?: () => void;
    show: boolean;
  }> = [
    {
      id: 'notif',
      label: 'الإشعارات والأذان',
      ok: Boolean(perm?.notificationsEnabled),
      detail: perm?.notificationsEnabled
        ? 'مفعّلة وتعمل في وقتها.'
        : 'موقوفة — اضغط لتفعيلها أو فتح إعدادات الإشعارات.',
      icon: Bell,
      actionLabel: 'فتح الإعدادات',
      onAction: () => void fixNotifications(),
      show: true,
    },
    {
      id: 'exact',
      label: 'المنبهات الدقيقة (للأذان)',
      ok: perm ? perm.canScheduleExactAlarms : true,
      detail: perm?.canScheduleExactAlarms
        ? 'مفعّلة — يصدر الأذان في لحظته.'
        : 'مقيّدة — قد يتأخر الأذان إذا لم تُفعّل.',
      icon: Clock,
      actionLabel: 'تفعيل الآن',
      onAction: fixExactAlarms,
      show: Boolean(perm?.isAndroidBridge),
    },
    {
      id: 'battery',
      label: 'العمل في الخلفية (البطارية)',
      ok: perm ? perm.ignoringBattery : true,
      detail: perm?.ignoringBattery
        ? 'مستثنى من توفير البطارية.'
        : 'مقيّد بالبطارية — قد يوقف النظام الأذان والتطبيق مغلق.',
      icon: BatteryCharging,
      actionLabel: 'فتح الإعدادات',
      onAction: fixBattery,
      show: Boolean(perm?.isAndroidBridge),
    },
    {
      id: 'autostart',
      label: 'التشغيل التلقائي والعمل في الخلفية',
      ok: true,
      detail: 'ضروري على معظم الهواتف (شاومي، سامسونج، هواوي، أوبو، ريلمي، فيفو وغيرها) ليعمل الأذان والتكرار بعد إغلاق التطبيق.',
      icon: Smartphone,
      actionLabel: 'فتح الإعدادات',
      onAction: fixAutostart,
      show: Boolean(perm?.isAndroidBridge),
    },
    {
      id: 'mic',
      label: 'الميكروفون (التسميع والحفظ)',
      ok: Boolean(perm?.micGranted),
      detail: perm?.micGranted
        ? 'مسموح — جاهز للتسميع وتقييم الحفظ.'
        : 'غير مفعّل بعد — اضغط لمنح الإذن عند التسميع.',
      icon: Mic,
      actionLabel: 'تفعيل / إعدادات',
      onAction: () => void fixMic(),
      show: true,
    },
    {
      id: 'ai',
      label: 'خادم الذكاء الاصطناعي والصوت',
      ok: Boolean(ai?.ok && ai?.hasKey),
      detail: ai ? ai.message : 'جارٍ فحص الاتصال...',
      icon: Wifi,
      actionLabel: ai && !(ai.ok && ai.hasKey) ? 'إعادة المحاولة' : undefined,
      onAction: ai && !(ai.ok && ai.hasKey) ? () => void runCheck() : undefined,
      show: true,
    },
  ];

  const hasAnyIssue = rows.some((r) => r.show && !r.ok);

  return (
    <div className="rounded-2xl p-5 bg-white dark:bg-[#071A31] border border-[#0B2442]/15 dark:border-white/10 space-y-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {hasAnyIssue ? (
            <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
          ) : (
            <ShieldCheck className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          )}
          <div>
            <h2 className="text-sm font-display font-bold">فحص الصلاحيات واتصال التطبيق</h2>
            <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7]">
              {hasAnyIssue
                ? 'اضغط على أي عنصر يحتاج إصلاح ليفتح لك الإعداد الصحيح مباشرة.'
                : 'كل الصلاحيات واتصال الذكاء الاصطناعي تعمل بشكل ممتاز.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void runCheck()}
          disabled={checking}
          className="px-3 py-1.5 rounded-xl border border-[#0B2442]/20 dark:border-white/20 text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
          <span>إعادة الفحص</span>
        </button>
      </div>

      <div className="divide-y divide-[#0B2442]/8 dark:divide-white/8">
        {rows.filter((r) => r.show).map((row) => {
          const Icon = row.icon;
          const isAutostart = row.id === 'autostart';
          return (
            <div key={row.id} className="py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                    isAutostart
                      ? 'bg-[#E6C677]/15 text-[#8A6721] dark:text-[#F3D992]'
                      : row.ok
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400'
                      : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold flex items-center gap-1.5">
                    <span>{row.label}</span>
                    {!isAutostart && (
                      row.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                      )
                    )}
                  </p>
                  <p className="text-[11px] text-[#5B6F67] dark:text-[#9CB0A7] leading-5">
                    {row.detail}
                  </p>
                </div>
              </div>
              {(isAutostart || !row.ok) && row.onAction && row.actionLabel && (
                <button
                  type="button"
                  onClick={row.onAction}
                  className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold shrink-0 cursor-pointer ${
                    isAutostart
                      ? 'bg-[#E6C677]/15 border-[#E6C677]/40 text-[#8A6721] dark:text-[#F3D992]'
                      : 'bg-amber-500/20 border-amber-500/40 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {row.actionLabel}
                </button>
              )}
            </div>
          );
        })}
      </div>

      {hint && (
        <p className="text-[11px] text-[#8A6721] dark:text-[#F3D992] bg-[#FBF8EF] dark:bg-white/5 border border-[#E6C677]/35 rounded-xl px-3 py-2 leading-5">
          {hint}
        </p>
      )}
    </div>
  );
}

// 4. App Tips & Best Performance Guide (clean end-user view)
export function AndroidDownloadView({ onBack }: { onBack: () => void }) {
  return (
    <div className="space-y-5 pb-10 max-w-3xl mx-auto">
      <PageHeader
        title="إرشادات تشغيل التطبيق بأفضل أداء"
        subtitle="لضمان عمل الأذان والتكرار والتنبيهات في وقتها على هاتفك"
        onBack={onBack}
      />

      <div className="rounded-2xl p-6 bg-white dark:bg-[#071A31] border border-[#0B2442]/10 dark:border-white/10 space-y-3 text-sm leading-7 text-[#3C5149] dark:text-[#C5D6CF]">
        <h2 className="text-lg font-display font-bold text-[#0B2442] dark:text-[#E6C677]">
          إعدادات مهمة لجميع الهواتف
        </h2>
        <ul className="list-disc list-inside space-y-2">
          <li>فعّل <strong>الإشعارات</strong> لتصلك تنبيهات الصلاة والذكر والتجويد والختمة.</li>
          <li>فعّل <strong>المنبهات الدقيقة</strong> ليصدر الأذان في اللحظة المحددة تمامًا.</li>
          <li>اضبط <strong>البطارية</strong> على «غير مقيّد / بدون تحسين» لمنع إيقاف الصوت في الخلفية.</li>
          <li>فعّل <strong>التشغيل التلقائي</strong> أو السماح بالعمل بالخلفية حسب نوع هاتفك (شاومي، سامسونج، هواوي، أوبو، ريلمي، فيفو، وغيرها).</li>
        </ul>
      </div>
    </div>
  );
}

