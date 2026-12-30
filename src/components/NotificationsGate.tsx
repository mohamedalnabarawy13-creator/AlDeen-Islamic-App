import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BatteryCharging,
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  Clock,
  GraduationCap,
  Mic,
  RefreshCw,
  Repeat,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { APP_ASSETS } from '../data/assets';
import {
  AndroidPermissionHealth,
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
import { UserSettings } from '../types/app';

const NOTIFICATIONS_GATE_KEY = 'aldeen_notifications_gate_v2';
const AUTOSTART_ACK_KEY = 'aldeen_autostart_setup_ack_v2';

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
  const [autostartChecked, setAutostartChecked] = useState(() => {
    try {
      return localStorage.getItem(AUTOSTART_ACK_KEY) === 'true';
    } catch {
      return false;
    }
  });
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

  const recheckHealth = useCallback(async () => {
    const h = await getAndroidPermissionHealth();
    setHealth(h);
    if (h.notificationsEnabled) {
      setStatus('granted');
    } else if (h.browserNotifState === 'denied') {
      setStatus('denied');
    }
    return h;
  }, []);

  // Recheck OS permission status on mount and whenever returning from device Settings
  useEffect(() => {
    void recheckHealth();
    const onReturn = () => {
      if (document.visibilityState === 'visible') {
        void recheckHealth();
      }
    };
    const onFocus = () => {
      void recheckHealth();
    };
    document.addEventListener('visibilitychange', onReturn);
    window.addEventListener('focus', onFocus);
    return () => {
      document.removeEventListener('visibilitychange', onReturn);
      window.removeEventListener('focus', onFocus);
    };
  }, [recheckHealth]);

  const handleEnableNotifications = async () => {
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

    const latest = await recheckHealth();
    setRequesting(false);

    if (granted || latest.notificationsEnabled) {
      setStatus('granted');
      setSettingsOpenedHint('تم تفعيل الإشعارات بنجاح. يُرجى مراجعة باقي الإعدادات بالأسفل لضمان عمل الأذان والذكر في وقتهما.');
    } else {
      setStatus('denied');
      if (openAndroidNotificationSettings() || openAndroidAppSettings()) {
        setSettingsOpenedHint('تم نقلك إلى إعدادات الإشعارات في هاتفك — فعّل السماح بالإشعارات ثم ارجع للتطبيق.');
      } else {
        setSettingsOpenedHint('يرجى السماح بالإشعارات من إعدادات الهاتف أو المتصفح ثم اضغط «إعادة الفحص».');
      }
    }
  };

  const handleOpenExactAlarm = () => {
    setSettingsOpenedHint('');
    if (openAndroidExactAlarmSettings() || openAndroidAppSettings()) {
      setSettingsOpenedHint('فعّل «المنبهات والتذكيرات الدقيقة» ليصدر الأذان في الثانية المحددة دون تأخير.');
    } else {
      setSettingsOpenedHint('من إعدادات الهاتف ← التطبيقات ← الدين الإسلامي ← المنبهات والتذكيرات ← سماح.');
    }
  };

  const handleOpenBattery = () => {
    setSettingsOpenedHint('');
    if (openAndroidBatterySettings() || openAndroidAppSettings()) {
      setSettingsOpenedHint('اختر تطبيق «الدين الإسلامي» واضبط البطارية على «غير مقيّد» أو «بدون تحسين للبطارية» ليعمل الأذان والتطبيق مغلق.');
    } else {
      setSettingsOpenedHint('من إعدادات الهاتف ← البطارية ← تحسين البطارية ← الدين الإسلامي ← غير مقيّد.');
    }
  };

  const handleOpenAutostart = () => {
    setSettingsOpenedHint('');
    setAutostartChecked(true);
    try {
      localStorage.setItem(AUTOSTART_ACK_KEY, 'true');
    } catch {
      // ignore
    }
    if (openAndroidAutostartSettings() || openAndroidAppSettings()) {
      setSettingsOpenedHint('فعّل «التشغيل التلقائي» أو «السماح بالعمل في الخلفية» لتطبيق الدين الإسلامي (قد يختلف المسمى حسب نوع هاتفك: شاومي، سامسونج، هواوي، أوبو، ريلمي، فيفو، وغيرها).');
    } else {
      setSettingsOpenedHint('من إعدادات الهاتف ← التطبيقات ← الدين الإسلامي ← فعّل التشغيل التلقائي أو السماح بالنشاط في الخلفية.');
    }
  };

  const handleEnableMic = async () => {
    setSettingsOpenedHint('');
    const result = await requestMicrophonePermissionSafe();
    if (result === 'granted') {
      setSettingsOpenedHint('تم تفعيل الميكروفون بنجاح للتسميع وتقييم الحفظ.');
    } else if (openAndroidAppSettings()) {
      setSettingsOpenedHint('تم فتح إعدادات التطبيق — ادخل على «الأذونات» ← «الميكروفون» واختر السماح.');
    } else {
      setSettingsOpenedHint('يرجى السماح باستخدام الميكروفون من إعدادات الهاتف أو المتصفح لاستخدام ميزة التسميع.');
    }
    await recheckHealth();
  };

  const notifOk = status === 'granted' || Boolean(health?.notificationsEnabled);
  const exactOk = health ? health.canScheduleExactAlarms : false;
  const batteryOk = health ? health.ignoringBattery : false;
  const micOk = Boolean(health?.micGranted);
  const isBridge = Boolean(health?.isAndroidBridge);

  const reminderToggles = [
    { id: 'adhan', label: 'أذان الصلوات', icon: Bell, on: adhanOn, toggle: () => setAdhanOn((v) => !v) },
    { id: 'dhikr', label: 'تكرار الذكر', icon: Repeat, on: dhikrOn, toggle: () => setDhikrOn((v) => !v) },
    { id: 'tajweed', label: 'التجويد اليومي', icon: GraduationCap, on: tajweedOn, toggle: () => setTajweedOn((v) => !v) },
    { id: 'khatma', label: 'ورد الختمة', icon: BookOpen, on: khatmaOn, toggle: () => setKhatmaOn((v) => !v) },
  ];

  const setupRows = [
    {
      id: 'notif',
      title: 'يرجى تفعيل الإشعارات',
      desc: 'ضروري لوصول الأذان وتنبيهات الذكر والتجويد والختمة في وقتها.',
      icon: Bell,
      done: notifOk,
      actionLabel: notifOk ? 'مفعّل' : 'تفعيل الآن',
      onAction: () => void handleEnableNotifications(),
      alwaysClickable: true,
    },
    {
      id: 'exact',
      title: 'يرجى تفعيل المنبهات الدقيقة',
      desc: 'ليصدر الأذان في اللحظة المحددة تمامًا حتى مع قفل الشاشة.',
      icon: Clock,
      done: isBridge && exactOk,
      actionLabel: isBridge && exactOk ? 'مفعّل' : 'فتح الإعداد',
      onAction: handleOpenExactAlarm,
      alwaysClickable: true,
    },
    {
      id: 'battery',
      title: 'يرجى ضبط البطارية على «غير مقيّد»',
      desc: 'يمنع النظام من إيقاف الأذان وتكرار الذكر عند إغلاق التطبيق أو سكون الهاتف.',
      icon: BatteryCharging,
      done: isBridge && batteryOk,
      actionLabel: isBridge && batteryOk ? 'مضبوط' : 'ضبط البطارية',
      onAction: handleOpenBattery,
      alwaysClickable: true,
    },
    {
      id: 'autostart',
      title: 'يرجى تفعيل التشغيل التلقائي والعمل بالخلفية',
      desc: 'مهم على جميع الهواتف (مثل شاومي وHyperOS، سامسونج، هواوي، أوبو، ريلمي، فيفو وغيرها) ليعمل التطبيق دائمًا في الخلفية.',
      icon: Smartphone,
      done: autostartChecked,
      actionLabel: autostartChecked ? 'إعادة الفتح' : 'فتح الإعداد',
      onAction: handleOpenAutostart,
      alwaysClickable: true,
    },
    {
      id: 'mic',
      title: 'يرجى السماح بالميكروفون (للتسميع)',
      desc: 'مطلوب فقط لاستخدام ميزة التسميع الصوتي وتقييم حفظ القرآن.',
      icon: Mic,
      done: micOk,
      actionLabel: micOk ? 'مسموح' : 'السماح الآن',
      onAction: () => void handleEnableMic(),
      alwaysClickable: true,
    },
  ];

  const allPrimaryReady = notifOk && (!isBridge || (exactOk && batteryOk));

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[105] min-h-[100dvh] w-full bg-gradient-to-b from-[#040F1E] via-[#071A31] to-[#040F1E] text-white flex flex-col items-center justify-center p-4 sm:p-5 islamic-geo-bg overflow-y-auto"
    >
      <div className="w-full max-w-md rounded-3xl navy-glass-card p-5 sm:p-6 space-y-4 my-auto">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-2xl overflow-hidden border-2 border-[#E6C677] mx-auto shadow-lg">
            <img src={APP_ASSETS.appIcon} alt="الدين الإسلامي" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-xl sm:text-2xl font-display font-bold text-[#F3D992]">
            إعداد الهاتف قبل الدخول
          </h1>
          <p className="text-xs text-white/85 leading-6">
            يرجى تفعيل الإعدادات التالية على هاتفك ليصلك الأذان وتكرار الذكر وجميع التذكيرات بدقة حتى عند إغلاق التطبيق.
          </p>
        </div>

        {/* Universal Setup Checklist */}
        <div className="space-y-2">
          {setupRows.map((row) => {
            const Icon = row.icon;
            return (
              <div
                key={row.id}
                className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 transition-all ${
                  row.done
                    ? 'bg-emerald-950/35 border-emerald-400/40'
                    : 'bg-[#0B2442]/85 border-[#E6C677]/45'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <span
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      row.done
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-[#E6C677]/15 text-[#F3D992]'
                    }`}
                  >
                    {row.done ? <CheckCircle2 className="w-4 h-4" /> : <Icon className="w-4 h-4" />}
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-[13px] font-bold text-white leading-snug">
                      {row.title}
                    </p>
                    <p className="text-[11px] text-white/75 leading-4 mt-0.5">
                      {row.desc}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={row.onAction}
                  disabled={requesting && row.id === 'notif'}
                  className={`min-h-[36px] px-3 rounded-xl text-[11px] font-bold shrink-0 flex items-center gap-1 cursor-pointer transition-colors disabled:opacity-60 ${
                    row.done
                      ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                      : 'bg-gradient-to-l from-[#F3D992] to-[#D4AF56] text-[#061527]'
                  }`}
                >
                  <span>{row.actionLabel}</span>
                  {!row.done && <ChevronLeft className="w-3.5 h-3.5" />}
                </button>
              </div>
            );
          })}
        </div>

        {/* Choose which alerts to turn on */}
        <div className="space-y-2 pt-1">
          <p className="text-[11px] font-semibold text-[#F3D992]">
            اختر التنبيهات التي تريد تفعيلها تلقائيًا:
          </p>
          <div className="grid grid-cols-2 gap-2">
            {reminderToggles.map((it) => {
              const Icon = it.icon;
              return (
                <button
                  key={it.id}
                  type="button"
                  onClick={it.toggle}
                  className={`p-2.5 rounded-xl border text-right flex items-center gap-2 cursor-pointer transition-all ${
                    it.on
                      ? 'bg-[#0B2442]/90 border-[#E6C677]/60 text-white'
                      : 'bg-black/25 border-white/15 text-white/60'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${it.on ? 'text-[#F3D992]' : ''}`} />
                  <span className="text-[11px] font-bold truncate flex-1">{it.label}</span>
                  <span
                    className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                      it.on ? 'bg-[#E6C677] text-[#061527]' : 'border border-white/30'
                    }`}
                  >
                    {it.on && <CheckCircle2 className="w-3 h-3" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Status / Hint */}
        {allPrimaryReady && (
          <div className="rounded-xl bg-emerald-900/55 border border-emerald-400/45 p-2.5 text-[11px] text-emerald-200 flex items-center gap-2 justify-center font-bold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>الإعدادات الأساسية جاهزة — يمكنك دخول التطبيق الآن.</span>
          </div>
        )}

        {settingsOpenedHint && (
          <p className="text-[11px] text-[#F3D992] text-center leading-5 bg-white/5 rounded-xl px-3 py-2 border border-white/15 flex items-start gap-2 text-right">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{settingsOpenedHint}</span>
          </p>
        )}

        {/* Primary Actions */}
        <div className="space-y-2 pt-1">
          {!notifOk ? (
            <button
              type="button"
              disabled={requesting}
              onClick={handleEnableNotifications}
              className="w-full min-h-[50px] rounded-2xl bg-gradient-to-l from-[#F3D992] via-[#E6C677] to-[#C8A24D] text-[#061527] text-sm sm:text-base font-bold flex items-center justify-center gap-2 shadow-lg cursor-pointer hover:brightness-105 disabled:opacity-70"
            >
              <Bell className="w-5 h-5" />
              <span>{requesting ? 'جارٍ التفعيل...' : 'تفعيل الإشعارات والمتابعة'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => finishGate(true)}
              className="w-full min-h-[50px] rounded-2xl bg-gradient-to-l from-[#F3D992] via-[#E6C677] to-[#C8A24D] text-[#061527] text-sm sm:text-base font-bold flex items-center justify-center gap-2 shadow-lg cursor-pointer hover:brightness-105"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>دخول التطبيق الآن</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void recheckHealth()}
              className="flex-1 min-h-[40px] rounded-xl border border-white/25 text-xs text-white/90 hover:bg-white/10 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>إعادة الفحص</span>
            </button>
            {!notifOk && (
              <button
                type="button"
                onClick={() => finishGate(false)}
                className="flex-1 min-h-[40px] rounded-xl border border-white/20 text-xs text-white/75 hover:bg-white/10 cursor-pointer"
              >
                متابعة لاحقًا
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
