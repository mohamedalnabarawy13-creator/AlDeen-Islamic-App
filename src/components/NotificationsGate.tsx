import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BatteryCharging,
  Bell,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  RefreshCw,
  Repeat,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import { APP_ASSETS } from '../data/assets';
import {
  AndroidPermissionHealth,
  ensureNativeNotificationReady,
  getAndroidPermissionHealth,
  isNativeNotificationsAvailable,
  openAndroidAppSettings,
  openAndroidBatterySettings,
  openAndroidExactAlarmSettings,
  openAndroidNotificationSettings,
} from '../services/nativeNotifications';
import { UserSettings } from '../types/app';

const NOTIFICATIONS_GATE_KEY = 'aldeen_notifications_gate_v1';

export function isNotificationsGateDone(): boolean {
  try {
    return localStorage.getItem(NOTIFICATIONS_GATE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function NotificationsGate({
  settings,
  onUpdateSettings,
  onComplete,
}: {
  settings: UserSettings;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onComplete: () => void;
}) {
  const [adhanOn, setAdhanOn] = useState(true);
  const [dhikrOn, setDhikrOn] = useState(true);
  const [tajweedOn, setTajweedOn] = useState(true);
  const [khatmaOn, setKhatmaOn] = useState(true);
  const [requesting, setRequesting] = useState(false);
  const [health, setHealth] = useState<AndroidPermissionHealth | null>(null);
  const [status, setStatus] = useState<'idle' | 'granted' | 'denied'>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') return 'granted';
      if (Notification.permission === 'denied') return 'denied';
    }
    return 'idle';
  });
  const [settingsOpenedHint, setSettingsOpenedHint] = useState('');

  const finishGate = useCallback(
    (notifGranted: boolean) => {
      onUpdateSettings({
        notificationsEnabled: notifGranted,
        prayerModes: adhanOn
          ? { Fajr: 'full', Dhuhr: 'full', Asr: 'full', Maghrib: 'full', Isha: 'full' }
          : settings.prayerModes,
        dhikrReminderEnabled: dhikrOn,
        tajweedReminderEnabled: tajweedOn,
        khatmaReminderEnabled: khatmaOn,
      });
      try {
        localStorage.setItem(NOTIFICATIONS_GATE_KEY, 'true');
      } catch {
        // ignore
      }
      onComplete();
    },
    [adhanOn, dhikrOn, khatmaOn, onComplete, onUpdateSettings, settings.prayerModes, tajweedOn]
  );

  const recheckHealth = useCallback(async (autoAdvanceIfReady = false) => {
    const h = await getAndroidPermissionHealth();
    setHealth(h);
    if (h.notificationsEnabled) {
      setStatus('granted');
      setSettingsOpenedHint('');
      if (
        autoAdvanceIfReady &&
        (!h.isAndroidBridge || (h.canScheduleExactAlarms && h.ignoringBattery))
      ) {
        window.setTimeout(() => finishGate(true), 500);
      }
    }
    return h;
  }, [finishGate]);

  // Check real OS permission status on mount and whenever returning from Android Settings
  useEffect(() => {
    void recheckHealth(false);
    const onReturn = () => {
      if (document.visibilityState === 'visible') {
        void recheckHealth(true);
      }
    };
    const onFocus = () => {
      void recheckHealth(true);
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onFocus);
    };
  }, [recheckHealth]);

  const handleEnableAll = async () => {
    setRequesting(true);
    setSettingsOpenedHint('');
    let granted = false;

    try {
      if (isNativeNotificationsAvailable()) {
        granted = await ensureNativeNotificationReady();
      }
      if ('Notification' in window) {
        if (Notification.permission === 'granted') {
          granted = true;
        } else if (Notification.permission === 'default') {
          const perm = await Notification.requestPermission();
          granted = perm === 'granted' || granted;
        }
      }
    } catch {
      // ignore browser restriction
    }

    const latestHealth = await recheckHealth(false);
    setRequesting(false);

    if (granted || latestHealth.notificationsEnabled) {
      setStatus('granted');
      const needsAndroidFollowUp =
        latestHealth.isAndroidBridge &&
        (!latestHealth.canScheduleExactAlarms || !latestHealth.ignoringBattery);
      if (!needsAndroidFollowUp) {
        window.setTimeout(() => finishGate(true), 600);
      }
    } else {
      setStatus('denied');
      // On APK with bridge, if user tapped enable while blocked at OS level, offer direct jump
      if (latestHealth.isAndroidBridge) {
        const opened = openAndroidNotificationSettings();
        if (opened) {
          setSettingsOpenedHint('تم فتح إعدادات إشعارات التطبيق في هاتفك — فعّل الإذن ثم عد للتطبيق.');
        }
      }
    }
  };

  const handleOpenNotifSettings = () => {
    if (openAndroidNotificationSettings() || openAndroidAppSettings()) {
      setSettingsOpenedHint('تم توجيهك إلى إعدادات إشعارات التطبيق. فعّل السماح بالإشعارات ثم ارجع هنا.');
    } else {
      setSettingsOpenedHint('اضغط أيقونة القفل بجوار عنوان الموقع في المتصفح ← الإشعارات ← سماح، ثم اضغط إعادة الفحص.');
    }
  };

  const handleOpenExactAlarmSettings = () => {
    if (openAndroidExactAlarmSettings() || openAndroidAppSettings()) {
      setSettingsOpenedHint('فعّل خيار «التنبيهات والتذكيرات / المنبهات الدقيقة» ليعمل الأذان في الثانية المحددة.');
    }
  };

  const handleOpenBatterySettings = () => {
    if (openAndroidBatterySettings() || openAndroidAppSettings()) {
      setSettingsOpenedHint('اختر تطبيق «الدين الإسلامي» واضبطه على «غير مقيّد / بدون تحسين للبطارية» لضمان عمل الأذان والتطبيق مغلق.');
    }
  };

  const needsExactAlarmFix = Boolean(health?.isAndroidBridge && !health.canScheduleExactAlarms);
  const needsBatteryFix = Boolean(health?.isAndroidBridge && !health.ignoringBattery);
  const allReady = status === 'granted' && !needsExactAlarmFix && !needsBatteryFix;

  const items = [
    {
      id: 'adhan',
      title: 'أذان الصلوات الخمس بالصوت والصورة',
      desc: 'تشغيل صوت المؤذن الفعلي وصورة الكعبة أو الطبيعة عند كل صلاة حتى لو التطبيق مغلق.',
      icon: Bell,
      checked: adhanOn,
      toggle: () => setAdhanOn((v) => !v),
    },
    {
      id: 'dhikr',
      title: 'تكرار الذكر والصلاة على النبي ﷺ',
      desc: 'تذكير صوتي هادئ تلقائيًا حسب المدة التي تختارها.',
      icon: Repeat,
      checked: dhikrOn,
      toggle: () => setDhikrOn((v) => !v),
    },
    {
      id: 'tajweed',
      title: 'تذكير درس التجويد اليومي',
      desc: 'تنبيه بسيط يوميًا في موعدك لمتابعة إتقان التلاوة.',
      icon: GraduationCap,
      checked: tajweedOn,
      toggle: () => setTajweedOn((v) => !v),
    },
    {
      id: 'khatma',
      title: 'تذكير ورد الختمة اليومي',
      desc: 'تذكير يومي للمداومة على قراءة وردك من القرآن الكريم.',
      icon: BookOpen,
      checked: khatmaOn,
      toggle: () => setKhatmaOn((v) => !v),
    },
  ];

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[105] min-h-[100dvh] w-full bg-gradient-to-b from-[#040F1E] via-[#071A31] to-[#040F1E] text-white flex flex-col items-center justify-center p-5 islamic-geo-bg overflow-y-auto"
    >
      <div className="w-full max-w-md rounded-3xl navy-glass-card p-6 space-y-4 my-auto">
        <div className="text-center space-y-2.5">
          <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-[#E6C677] mx-auto shadow-lg">
            <img src={APP_ASSETS.appIcon} alt="الدين الإسلامي" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-2xl font-display font-bold text-[#F3D992]">
            تفعيل الإشعارات كاملةً
          </h1>
          <p className="text-xs sm:text-sm text-white/85 leading-6">
            قبل دخول التطبيق، فعّل إشعارات الأذان والذكر والتجويد والختمة وشريط الصلاة القادمة لتصلك في وقتها بالصوت والصورة حتى وأنت في تطبيق آخر.
          </p>
        </div>

        <div className="space-y-2">
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <button
                key={it.id}
                type="button"
                onClick={it.toggle}
                className={`w-full p-3 rounded-2xl border text-right flex items-center gap-3 cursor-pointer transition-all ${
                  it.checked
                    ? 'bg-[#0B2442]/90 border-[#E6C677]/65'
                    : 'bg-black/25 border-white/15 opacity-75'
                }`}
              >
                <span className="w-10 h-10 rounded-xl bg-[#E6C677]/15 text-[#F3D992] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white leading-snug">{it.title}</p>
                  <p className="text-[11px] text-white/75 leading-5">{it.desc}</p>
                </div>
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                    it.checked ? 'bg-[#E6C677] text-[#061527]' : 'border border-white/35'
                  }`}
                >
                  {it.checked && <CheckCircle2 className="w-4 h-4" />}
                </span>
              </button>
            );
          })}
        </div>

        {status === 'granted' && (
          <div className="rounded-xl bg-emerald-900/60 border border-emerald-400/50 p-3 text-xs text-emerald-200 flex items-center gap-2 justify-center font-bold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {allReady
                ? 'تم تفعيل الإشعارات بنجاح! جارٍ المتابعة...'
                : 'تم تفعيل الإشعارات الأساسية بنجاح — اضبط الإعدادات الإضافية بالأسفل لأذان أدق:'}
            </span>
          </div>
        )}

        {status === 'denied' && (
          <div className="rounded-2xl bg-amber-950/75 border border-amber-400/55 p-3.5 text-xs text-amber-100 space-y-2.5 leading-6">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
              <span>
                إذن الإشعارات موقوف أو محظور حاليًا. اضغط الزر بالأسفل للانتقال مباشرةً إلى إعدادات الإشعارات وتفعيلها ثم عد للتطبيق.
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleOpenNotifSettings}
                className="min-h-[42px] px-3 rounded-xl bg-amber-400 text-[#1F1602] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>فتح إعدادات الإشعارات</span>
              </button>
              <button
                type="button"
                onClick={() => void recheckHealth(true)}
                className="min-h-[42px] px-3 rounded-xl border border-amber-300/50 text-amber-100 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer hover:bg-amber-400/10"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>أعد الفحص الآن</span>
              </button>
            </div>
          </div>
        )}

        {/* Android 12+ exact alarm & battery guidance */}
        {(needsExactAlarmFix || needsBatteryFix) && (
          <div className="rounded-2xl bg-black/35 border border-[#E6C677]/45 p-3.5 space-y-2 text-xs">
            <p className="font-bold text-[#F3D992]">
              خطوات سريعة لضمان عمل الأذان والتطبيق مغلق:
            </p>
            {needsExactAlarmFix && (
              <button
                type="button"
                onClick={handleOpenExactAlarmSettings}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#E6C677]/15 border border-[#E6C677]/45 text-white flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2 font-semibold">
                  <Clock className="w-4 h-4 text-[#F3D992]" />
                  <span>تفعيل المنبهات الدقيقة</span>
                </span>
                <span className="text-[11px] text-[#F3D992] font-bold">فتح الإعدادات ←</span>
              </button>
            )}
            {needsBatteryFix && (
              <button
                type="button"
                onClick={handleOpenBatterySettings}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#E6C677]/15 border border-[#E6C677]/45 text-white flex items-center justify-between gap-2 cursor-pointer"
              >
                <span className="flex items-center gap-2 font-semibold">
                  <BatteryCharging className="w-4 h-4 text-[#F3D992]" />
                  <span>استثناء من توفير البطارية</span>
                </span>
                <span className="text-[11px] text-[#F3D992] font-bold">فتح الإعدادات ←</span>
              </button>
            )}
          </div>
        )}

        {settingsOpenedHint && (
          <p className="text-[11px] text-[#F3D992] text-center leading-5 bg-white/5 rounded-xl px-3 py-2 border border-white/15">
            {settingsOpenedHint}
          </p>
        )}

        <div className="space-y-2 pt-1">
          {status === 'granted' ? (
            <button
              type="button"
              onClick={() => finishGate(true)}
              className="w-full min-h-[52px] rounded-2xl bg-gradient-to-l from-[#F3D992] via-[#E6C677] to-[#C8A24D] text-[#061527] text-base font-bold flex items-center justify-center gap-2 shadow-lg cursor-pointer hover:brightness-105"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>دخول التطبيق الآن</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={requesting}
              onClick={handleEnableAll}
              className="w-full min-h-[52px] rounded-2xl bg-gradient-to-l from-[#F3D992] via-[#E6C677] to-[#C8A24D] text-[#061527] text-base font-bold flex items-center justify-center gap-2 shadow-lg cursor-pointer hover:brightness-105 disabled:opacity-70"
            >
              <Bell className="w-5 h-5" />
              <span>{requesting ? 'جارٍ طلب الإذن...' : 'تفعيل جميع الإشعارات والمتابعة'}</span>
            </button>
          )}

          {status === 'denied' && (
            <button
              type="button"
              onClick={() => finishGate(false)}
              className="w-full min-h-[42px] rounded-xl border border-white/25 text-xs text-white/85 hover:bg-white/10 cursor-pointer"
            >
              متابعة الآن (يمكن التفعيل لاحقًا من الإعدادات)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
