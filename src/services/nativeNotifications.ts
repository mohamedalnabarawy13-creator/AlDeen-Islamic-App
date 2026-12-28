import { AdhanMode, PrayerKey, PrayerTimesData } from '../types/app';
import { OBLIGATORY_PRAYERS, PRAYER_LABELS } from './prayerService';

interface CapLocalNotification {
  id: number;
  title: string;
  body: string;
  schedule?: {
    at?: Date;
    on?: { hour: number; minute: number };
    repeats?: boolean;
    every?: 'minute' | 'hour' | 'day';
    count?: number;
    allowWhileIdle?: boolean;
  };
  sound?: string;
  smallIcon?: string;
  channelId?: string;
  extra?: Record<string, unknown>;
}

interface CapLocalNotificationsPlugin {
  requestPermissions?: () => Promise<{ display?: string }>;
  checkPermissions?: () => Promise<{ display?: string }>;
  createChannel?: (opts: {
    id: string;
    name: string;
    description?: string;
    importance?: number;
    visibility?: number;
    vibration?: boolean;
    lights?: boolean;
    sound?: string;
  }) => Promise<void>;
  schedule: (opts: { notifications: CapLocalNotification[] }) => Promise<unknown>;
  cancel: (opts: { notifications: Array<{ id: number }> }) => Promise<unknown>;
  getPending?: () => Promise<{ notifications: Array<{ id: number }> }>;
}

function getPlugin(): CapLocalNotificationsPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { LocalNotifications?: CapLocalNotificationsPlugin };
      };
    }
  ).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.LocalNotifications || null;
}

export function isNativeNotificationsAvailable(): boolean {
  return Boolean(getPlugin());
}

export async function ensureNativeNotificationReady(): Promise<boolean> {
  const plugin = getPlugin();
  if (!plugin) return false;
  try {
    const check = plugin.checkPermissions ? await plugin.checkPermissions() : null;
    if (check?.display !== 'granted' && plugin.requestPermissions) {
      const req = await plugin.requestPermissions();
      if (req?.display !== 'granted') return false;
    }
    if (plugin.createChannel) {
      await plugin.createChannel({
        id: 'aldeen-adhan',
        name: 'الأذان ومواقيت الصلاة',
        description: 'تنبيهات الأذان الدقيقة في أوقات الصلوات الخمس حتى عند إغلاق التطبيق',
        importance: 5,
        visibility: 1,
        vibration: true,
        lights: true,
      });
      await plugin.createChannel({
        id: 'aldeen-dhikr',
        name: 'تكرار الذكر والصلاة على النبي',
        description: 'تذكيرات دورية بالذكر والصلاة على النبي ﷺ حسب المدة المختارة',
        importance: 4,
        visibility: 1,
        vibration: true,
      });
    }
    return true;
  } catch {
    return false;
  }
}

const PRAYER_NOTIF_BASE_ID = 1000;
const DHIKR_NOTIF_BASE_ID = 2000;
const MAX_DHIKR_SCHEDULE = 24;

/**
 * Schedule OS-level daily prayer notifications inside the standalone Android APK
 * so Adhan alerts fire on time even when the app is completely closed.
 */
export async function scheduleNativePrayerNotifications(
  prayerData: PrayerTimesData | null,
  prayerModes: Record<Exclude<PrayerKey, 'Sunrise'>, AdhanMode>
): Promise<boolean> {
  const plugin = getPlugin();
  if (!plugin || !prayerData) return false;
  try {
    const ok = await ensureNativeNotificationReady();
    if (!ok) return false;

    await plugin.cancel({
      notifications: OBLIGATORY_PRAYERS.map((_, i) => ({ id: PRAYER_NOTIF_BASE_ID + i })),
    });

    const notifications: CapLocalNotification[] = [];
    OBLIGATORY_PRAYERS.forEach((pKey, idx) => {
      if (prayerModes[pKey] === 'silent') return;
      const hm = (prayerData.timings[pKey] || '').slice(0, 5);
      const [hStr, mStr] = hm.split(':');
      const hour = Number(hStr);
      const minute = Number(mStr);
      if (!Number.isFinite(hour) || !Number.isFinite(minute)) return;
      const prayerName = PRAYER_LABELS[pKey];
      notifications.push({
        id: PRAYER_NOTIF_BASE_ID + idx,
        title: `حان الآن موعد صلاة ${prayerName}`,
        body: `الله أكبر، الله أكبر · بتوقيت ${prayerData.cityName}`,
        channelId: 'aldeen-adhan',
        schedule: {
          on: { hour, minute },
          repeats: true,
          allowWhileIdle: true,
        },
        extra: { type: 'adhan', prayerKey: pKey, prayerName },
      });
    });

    if (notifications.length > 0) {
      await plugin.schedule({ notifications });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Schedule up to 24 exact repeating dhikr reminders natively in Android APK
 * so the user receives alerts even when the app is closed or on another screen.
 */
export async function scheduleNativeDhikrNotifications(
  enabled: boolean,
  intervalMin: number,
  phrases: string[]
): Promise<boolean> {
  const plugin = getPlugin();
  if (!plugin) return false;
  try {
    const idsToCancel = Array.from({ length: MAX_DHIKR_SCHEDULE }, (_, i) => ({
      id: DHIKR_NOTIF_BASE_ID + i,
    }));
    await plugin.cancel({ notifications: idsToCancel });

    if (!enabled) return true;
    const ok = await ensureNativeNotificationReady();
    if (!ok) return false;

    const cleanPhrases = phrases.map((p) => p.trim()).filter(Boolean);
    const pool = cleanPhrases.length > 0 ? cleanPhrases : ['اللهم صلِّ وسلّم على سيّدنا محمد'];
    const safeMin = Math.max(1, Math.min(720, Math.round(intervalMin || 15)));
    const nowMs = Date.now();

    const notifications: CapLocalNotification[] = [];
    for (let i = 0; i < MAX_DHIKR_SCHEDULE; i++) {
      const phrase = pool[i % pool.length];
      notifications.push({
        id: DHIKR_NOTIF_BASE_ID + i,
        title: 'تذكير بالذِّكر والصلاة على النبي ﷺ',
        body: phrase,
        channelId: 'aldeen-dhikr',
        schedule: {
          at: new Date(nowMs + (i + 1) * safeMin * 60_000),
          allowWhileIdle: true,
        },
        extra: { type: 'dhikr', phrase },
      });
    }

    await plugin.schedule({ notifications });
    return true;
  } catch {
    return false;
  }
}
