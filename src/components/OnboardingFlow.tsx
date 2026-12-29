import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  MapPin,
  Moon,
  MousePointerClick,
  Sun,
} from 'lucide-react';
import { APP_ASSETS } from '../data/assets';
import { CITIES } from '../data/cities';
import { ThemeMode, UserSettings } from '../types/app';
import { ResilientImage } from './CommonUI';

const TOTAL_STEPS = 6;

export function OnboardingFlow({
  initialSettings,
  onComplete,
}: {
  initialSettings: UserSettings;
  onComplete: (next: UserSettings) => void;
}) {
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState<UserSettings>(initialSettings);
  const [cityQuery, setCityQuery] = useState('');
  const [gpsStatus, setGpsStatus] = useState('');

  const filteredCities = CITIES.filter(
    (c) =>
      c.city.includes(cityQuery) ||
      c.governorate.includes(cityQuery) ||
      c.country.includes(cityQuery)
  );

  const selectedCity = CITIES.find((c) => c.id === draft.cityId) || CITIES[0];

  const requestGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('جهازك لا يدعم تحديد الموقع؛ يمكنك اختيار مدينتك يدويًا.');
      return;
    }
    setGpsStatus('جارٍ طلب الإذن وتحديد الموقع...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setDraft((d) => ({
          ...d,
          useGps: true,
          gpsCoords: { lat: pos.coords.latitude, lng: pos.coords.longitude },
        }));
        setGpsStatus('تم تحديد موقعك بنجاح لحساب أدق للمواقيت والقبلة.');
      },
      () => {
        setGpsStatus('تم رفض الإذن أو تعذر التحديد؛ يمكنك المتابعة بالاختيار اليدوي.');
      },
      { timeout: 8000 }
    );
  };

  const handleNotificationChoice = async (accept: boolean) => {
    if (!accept) {
      setDraft((d) => ({ ...d, notificationsEnabled: false }));
      setStep(6);
      return;
    }
    try {
      if ('Notification' in window && Notification.permission === 'default') {
        const res = await Notification.requestPermission();
        setDraft((d) => ({ ...d, notificationsEnabled: res === 'granted' }));
      } else {
        setDraft((d) => ({ ...d, notificationsEnabled: true }));
      }
    } catch {
      setDraft((d) => ({ ...d, notificationsEnabled: true }));
    }
    setStep(6);
  };

  const finish = () => {
    onComplete({ ...draft, onboardingDone: true, tourDone: false });
  };

  const setTheme = (t: ThemeMode) => {
    setDraft((d) => ({ ...d, theme: t }));
    if (t === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#040F1E] text-[#0B1F3A] dark:text-[#ECF2EF] flex flex-col">
      {/* Subtle Top Progress Indicator */}
      <div className="w-full max-w-2xl mx-auto px-5 pt-6 pb-2">
        <div className="flex items-center justify-between text-xs text-[#4A5E56] dark:text-[#9CB0A7] mb-2">
          <span>الدين الإسلامي</span>
          <span className="tabular-nums">الخطوة {step} من {TOTAL_STEPS}</span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[#0B2442]/10 dark:bg-white/10 overflow-hidden">
          <div
            className="h-full bg-[#0B2442] dark:bg-[#E6C677] transition-all duration-300"
            style={{ width: `${(step / TOTAL_STEPS) * 100}%` }}
          />
        </div>
      </div>

      {/* Main Step Content */}
      <div className="flex-1 w-full max-w-2xl mx-auto px-5 py-6 flex flex-col justify-center">
        {step === 1 && (
          <div className="text-center space-y-6">
            <div className="mx-auto w-28 h-28 rounded-3xl overflow-hidden border border-[#E6C677]/40 shadow-sm">
              <ResilientImage
                src={APP_ASSETS.appIcon}
                alt="أيقونة تطبيق الدين الإسلامي"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="space-y-3">
              <h1 className="text-4xl font-display font-bold text-[#0B2442] dark:text-[#E6C677]">
                الدين الإسلامي
              </h1>
              <p className="text-base text-[#3D524A] dark:text-[#B8CBC3] leading-8 max-w-md mx-auto">
                رفيقك اليومي الهادئ للقرآن الكريم، مواقيت الصلاة، القبلة، الأذكار، الحديث النبوي، والتعلم الشرعي الموثق.
              </p>
              <p className="text-xs text-[#647870] dark:text-[#8CA39A]">
                دون الحاجة لتسجيل حساب خارجي · يعمل على الويب وهواتف أندرويد
              </p>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-5">
            <div>
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#0B2442] dark:text-[#E6C677]">
                عرّفنا بنفسك
              </h2>
              <p className="text-sm text-[#4A5E56] dark:text-[#9CB0A7] mt-1 leading-6">
                اكتب اسمك وسنّك ونوعك ليناديك التطبيق باسمك ويخصّص شرح «اسأل الشيخ» وراوي القصص حسب عمرك وأسلوبك (تُحفظ البيانات على جهازك فقط).
              </p>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-sm font-semibold block">الاسم الأول</label>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
                  placeholder="مثال: محمد، أحمد، فاطمة، سارة..."
                  className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] px-4 py-3.5 text-base focus:outline-none focus:ring-2 focus:ring-[#0B2442]/40 dark:focus:ring-[#E6C677]/50"
                  autoFocus
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-semibold block">السن (بالسنوات)</label>
                  <input
                    type="number"
                    min={5}
                    max={110}
                    inputMode="numeric"
                    value={draft.age ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setDraft((d) => ({
                        ...d,
                        age: raw === '' ? null : Math.max(5, Math.min(110, Number(raw))),
                      }));
                    }}
                    placeholder="مثال: 20"
                    className="w-full rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] px-4 py-3 text-base tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0B2442]/40 dark:focus:ring-[#E6C677]/50"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-semibold block">النوع</label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, gender: 'male' }))}
                      className={`min-h-[48px] rounded-xl border text-sm font-semibold cursor-pointer transition-colors ${
                        draft.gender === 'male'
                          ? 'border-[#0B2442] bg-[#0B2442] text-white dark:border-[#E6C677] dark:bg-[#E6C677] dark:text-[#040F1E]'
                          : 'border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31]'
                      }`}
                    >
                      ذكر
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraft((d) => ({ ...d, gender: 'female' }))}
                      className={`min-h-[48px] rounded-xl border text-sm font-semibold cursor-pointer transition-colors ${
                        draft.gender === 'female'
                          ? 'border-[#0B2442] bg-[#0B2442] text-white dark:border-[#E6C677] dark:bg-[#E6C677] dark:text-[#040F1E]'
                          : 'border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31]'
                      }`}
                    >
                      أنثى
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#0B2442] dark:text-[#E6C677]">
                إعدادات البداية الأساسية
              </h2>
              <p className="text-sm text-[#4A5E56] dark:text-[#9CB0A7] mt-1">
                اختر المظهر المريح لعينيك وحجم الخط المناسب للقراءة.
              </p>
            </div>

            <div className="space-y-2">
              <span className="text-sm font-medium">مظهر التطبيق</span>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`p-4 rounded-xl border flex flex-col items-center gap-2 cursor-pointer transition-colors ${
                    draft.theme === 'light'
                      ? 'border-[#0B2442] bg-[#0B2442]/10 text-[#0B2442]'
                      : 'border-[#0B2442]/15 dark:border-white/15 bg-white dark:bg-[#071A31]'
                  }`}
                >
                  <Sun className="w-5 h-5" />
                  <span className="text-sm font-medium">الوضع النهاري</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`p-4 rounded-xl border flex flex-col items-center gap-2 cursor-pointer transition-colors ${
                    draft.theme === 'dark'
                      ? 'border-[#E6C677] bg-[#E6C677]/15 text-[#E6C677]'
                      : 'border-[#0B2442]/15 dark:border-white/15 bg-white dark:bg-[#071A31]'
                  }`}
                >
                  <Moon className="w-5 h-5" />
                  <span className="text-sm font-medium">الوضع الليلي</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="font-medium">حجم خط المصحف</span>
                <span className="tabular-nums text-[#0B2442] dark:text-[#E6C677]">
                  {draft.mushafFontSize}px
                </span>
              </div>
              <input
                type="range"
                min={20}
                max={34}
                value={draft.mushafFontSize}
                onChange={(e) => setDraft((d) => ({ ...d, mushafFontSize: Number(e.target.value) }))}
                className="w-full accent-[#0B2442]"
              />
              <p
                className="font-quran text-center p-4 rounded-xl bg-[#EDF1F7] text-[#1F1A11] border border-[#E6C677]/30"
                style={{ fontSize: `${draft.mushafFontSize}px` }}
              >
                بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
              </p>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <div>
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#0B2442] dark:text-[#E6C677]">
                اختيار المحافظة والمدينة
              </h2>
              <p className="text-sm text-[#4A5E56] dark:text-[#9CB0A7] mt-1">
                لحساب مواقيت الصلاة واتجاه القبلة بدقة. طريقة الحساب الافتراضية لمصر: الهيئة المصرية العامة للمساحة.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder="ابحث باسم المحافظة أو المدينة..."
                className="flex-1 rounded-xl border border-[#0B2442]/20 dark:border-white/20 bg-white dark:bg-[#071A31] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0B2442]/40"
              />
              <button
                type="button"
                onClick={requestGps}
                className="min-h-[44px] px-4 rounded-xl border border-[#E6C677] text-[#8E6A22] dark:text-[#E6C677] text-xs font-medium flex items-center justify-center gap-2 hover:bg-[#E6C677]/10 cursor-pointer whitespace-nowrap"
              >
                <MapPin className="w-4 h-4" />
                <span>استخدام GPS (اختياري)</span>
              </button>
            </div>

            {gpsStatus && (
              <p className="text-xs text-[#0B2442] dark:text-[#E6C677]">{gpsStatus}</p>
            )}

            <div className="max-h-60 overflow-y-auto rounded-xl border border-[#0B2442]/15 dark:border-white/15 bg-white dark:bg-[#071A31] divide-y divide-[#0B2442]/10 dark:divide-white/10">
              {filteredCities.map((c) => {
                const active = draft.cityId === c.id && !draft.useGps;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setDraft((d) => ({ ...d, cityId: c.id, useGps: false, gpsCoords: null }))}
                    className={`w-full px-4 py-3 text-right flex items-center justify-between text-sm cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#0B2442]/10 text-[#0B2442] dark:bg-[#E6C677]/15 dark:text-[#E6C677] font-semibold'
                        : 'hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <span>{c.city}</span>
                    <span className="text-xs text-[#647870] dark:text-[#9CB0A7]">
                      {c.governorate} · {c.country}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-[#4A5E56] dark:text-[#9CB0A7]">
              المدينة المحددة: <strong>{draft.useGps ? 'موقعك عبر GPS' : `${selectedCity.city}، ${selectedCity.country}`}</strong>
            </p>
          </div>
        )}

        {step === 5 && (
          <div className="text-center space-y-6">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-[#0B2442]/10 dark:bg-[#E6C677]/15 flex items-center justify-center text-[#0B2442] dark:text-[#E6C677]">
              <Bell className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#0B2442] dark:text-[#E6C677]">
                تفعيل التنبيهات والإشعارات
              </h2>
              <p className="text-sm text-[#4A5E56] dark:text-[#9CB0A7] max-w-md mx-auto leading-7">
                هل ترغب في تفعيل تنبيهات مواقيت الصلاة والتذكير بالورد اليومي وأذكار الصباح والمساء؟ يمكنك تعديل كل صلاة لاحقًا أو الرفض والمتابعة بحرية.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center max-w-sm mx-auto">
              <button
                type="button"
                onClick={() => handleNotificationChoice(true)}
                className="flex-1 min-h-[46px] rounded-xl bg-[#0B2442] text-white font-medium text-sm hover:bg-[#061527] cursor-pointer"
              >
                نعم، فعّل التنبيهات
              </button>
              <button
                type="button"
                onClick={() => handleNotificationChoice(false)}
                className="flex-1 min-h-[46px] rounded-xl border border-[#0B2442]/20 dark:border-white/20 text-sm font-medium hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              >
                لا، ربما لاحقًا
              </button>
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="text-center space-y-6">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-[#0B2442]/10 dark:bg-[#E6C677]/15 flex items-center justify-center text-[#0B2442] dark:text-[#E6C677]">
              <MousePointerClick className="w-8 h-8" />
            </div>
            <div className="space-y-3 max-w-md mx-auto">
              <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#0B2442] dark:text-[#E6C677]">
                أهلًا بك{draft.name ? ` يا ${draft.name}` : ''} في الدين الإسلامي
              </h2>
              <p className="text-sm text-[#4A5E56] dark:text-[#9CB0A7] leading-7">
                تم إعداد تطبيقك بنجاح. عند دخول الشاشة الرئيسية سيبدأ معك مباشرةً{' '}
                <strong className="text-[#0B2442] dark:text-[#E6C677]">الدليل التعليمي التفاعلي</strong>{' '}
                ليشير لك بسهم واضح على كل جزء في الشاشة ويشرح لك وظيفته خطوة بخطوة.
              </p>
              <p className="text-xs text-[#647870] dark:text-[#8CA39A]">
                يمكنك تخطي الدليل في أي لحظة أو إعادته لاحقًا من الإعدادات.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Footer Navigation */}
      <div className="w-full max-w-2xl mx-auto px-5 pb-8 pt-4 flex items-center justify-between gap-3">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => s - 1)}
            className="min-h-[46px] px-5 rounded-xl border border-[#0B2442]/20 dark:border-white/20 text-sm font-medium flex items-center gap-2 hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>السابق</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={finish}
            className="text-xs text-[#5B6F67] dark:text-[#9CB0A7] hover:underline cursor-pointer"
          >
            تخطي والدخول مباشرة
          </button>
        )}

        {step < TOTAL_STEPS ? (
          step !== 5 && (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="min-h-[46px] px-6 rounded-xl bg-[#0B2442] text-white text-sm font-medium flex items-center gap-2 hover:bg-[#061527] cursor-pointer"
            >
              <span>التالي</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={finish}
            className="min-h-[46px] px-7 rounded-xl bg-[#0B2442] text-white text-sm font-semibold flex items-center gap-2 hover:bg-[#061527] cursor-pointer"
          >
            <span>دخول الشاشة الرئيسية</span>
            <ArrowLeft className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
