import React, { useState } from 'react';
import {
  AlertCircle,
  Bell,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Repeat,
  ShieldCheck,
} from 'lucide-react';
import { APP_ASSETS } from '../data/assets';
import { ensureNativeNotificationReady, isNativeNotificationsAvailable } from '../services/nativeNotifications';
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
  const [status, setStatus] = useState<'idle' | 'granted' | 'denied'>(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'granted') return 'granted';
      if (Notification.permission === 'denied') return 'denied';
    }
    return 'idle';
  });

  const finishGate = (notifGranted: boolean) => {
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
  };

  const handleEnableAll = async () => {
    setRequesting(true);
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
    } finally {
      setRequesting(false);
    }

    if (granted) {
      setStatus('granted');
      window.setTimeout(() => finishGate(true), 650);
    } else {
      setStatus('denied');
    }
  };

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
      className="fixed inset-0 z-[105] min-h-[100dvh] w-full bg-gradient-to-b from-[#04281E] via-[#064333] to-[#031B14] text-white flex flex-col items-center justify-center p-5 islamic-geo-bg overflow-y-auto"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#05231B]/92 border-2 border-[#C5A059]/60 shadow-2xl p-6 space-y-5 my-auto">
        <div className="text-center space-y-2.5">
          <div className="w-16 h-16 rounded-2xl overflow-hidden border-2 border-[#DFC389] mx-auto shadow-lg">
            <img src={APP_ASSETS.appIcon} alt="الدين الإسلامي" className="w-full h-full object-cover" />
          </div>
          <h1 className="text-2xl font-display font-bold text-[#F5DE9E]">
            تفعيل الإشعارات كاملةً
          </h1>
          <p className="text-xs sm:text-sm text-white/85 leading-6">
            قبل دخول التطبيق، فعّل إشعارات الأذان والذكر والتجويد والختمة لتصلك في وقتها بالصوت والصورة حتى وأنت في تطبيق آخر.
          </p>
        </div>

        <div className="space-y-2.5">
          {items.map((it) => {
            const Icon = it.icon;
            return (
              <button
                key={it.id}
                type="button"
                onClick={it.toggle}
                className={`w-full p-3.5 rounded-2xl border text-right flex items-center gap-3 cursor-pointer transition-all ${
                  it.checked
                    ? 'bg-[#0A4A38]/80 border-[#DFC389]/65'
                    : 'bg-black/25 border-white/15 opacity-75'
                }`}
              >
                <span className="w-10 h-10 rounded-xl bg-[#F0D58B]/15 text-[#F0D58B] flex items-center justify-center shrink-0">
                  <Icon className="w-5 h-5" />
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-white leading-snug">{it.title}</p>
                  <p className="text-[11px] text-white/75 leading-5">{it.desc}</p>
                </div>
                <span
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
                    it.checked ? 'bg-[#F0D58B] text-[#05231B]' : 'border border-white/35'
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
            <ShieldCheck className="w-4 h-4" />
            <span>تم تفعيل الإشعارات بنجاح! جارٍ الانتقال لتنزيل البيانات...</span>
          </div>
        )}

        {status === 'denied' && (
          <div className="rounded-xl bg-amber-950/65 border border-amber-400/45 p-3 text-xs text-amber-100 flex items-start gap-2 leading-6">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
            <span>
              المتصفح الحالي حظر طلب الإشعارات أو لم تمنح الإذن بعد. يمكنك السماح بها من إعدادات الهاتف/المتصفح (أو استخدام نسخة APK حيث تعمل المنبهات الدقيقة بالكامل).
            </span>
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={requesting || status === 'granted'}
            onClick={handleEnableAll}
            className="w-full min-h-[52px] rounded-2xl bg-gradient-to-l from-[#F2D583] to-[#C5A059] text-[#05231B] text-base font-bold flex items-center justify-center gap-2 shadow-lg cursor-pointer hover:brightness-105 disabled:opacity-70"
          >
            <Bell className="w-5 h-5" />
            <span>{requesting ? 'جارٍ طلب الإذن...' : 'تفعيل جميع الإشعارات والمتابعة'}</span>
          </button>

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
