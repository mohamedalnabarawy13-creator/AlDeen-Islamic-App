import { ADHAN_VOICES, AdhanVoiceId, getAdhanVoice } from '../data/adhanConfig';
import { pickDhikrAudioForPhrase, REAL_DHIKR_VOICES } from '../data/dhikrVoices';
import { AdhanMode, PrayerKey, PrayerTimesData } from '../types/app';
import { apiUrl, isNativeCapacitorApp } from './api';
import { OBLIGATORY_PRAYERS, PRAYER_LABELS } from './prayerService';

interface CapLocalNotification {
  id: number;
  title: string;
  body: string;
  largeBody?: string;
  summaryText?: string;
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
  largeIcon?: string;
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
      // Dedicated high-priority Android notification channel per real Muezzin voice
      // bound directly to bundled res/raw/adhan_*.mp3 so Android plays real Adhan even when closed!
      for (const voice of ADHAN_VOICES) {
        await plugin.createChannel({
          id: voice.channelId,
          name: `الأذان — ${voice.name}`,
          description: `صوت الأذان الفعلي (${voice.name}) يعمل في وقت الصلاة حتى عند إغلاق التطبيق`,
          importance: 5,
          visibility: 1,
          vibration: true,
          lights: true,
          sound: `${voice.rawResName}.mp3`,
        });
      }
      // Dedicated high-priority Android channels per exact single-phrase Dhikr MP3 (res/raw/dhikr_*.mp3)
      // so scheduled reminders play the exact chosen reverent voice even when the app is completely closed!
      for (const dv of REAL_DHIKR_VOICES) {
        await plugin.createChannel({
          id: `aldeen-dhikr-${dv.id}`,
          name: `ذكر — ${dv.name}`,
          description: `تذكير بالذكر (${dv.phraseLabel}) يعمل حتى عند إغلاق التطبيق`,
          importance: 4,
          visibility: 1,
          vibration: true,
          lights: true,
          sound: `${dv.rawResName}.mp3`,
        });
      }
      await plugin.createChannel({
        id: 'aldeen-dhikr',
        name: 'تكرار الذكر والصلاة على النبي',
        description: 'تذكيرات دورية بالذكر والصلاة على النبي ﷺ حسب المدة المختارة',
        importance: 4,
        visibility: 1,
        vibration: true,
      });
      await plugin.createChannel({
        id: 'aldeen-tajweed',
        name: 'دروس التجويد اليومية',
        description: 'تذكير يومي بدرس التجويد القصير',
        importance: 4,
        visibility: 1,
        vibration: true,
      });
      await plugin.createChannel({
        id: 'aldeen-khatma',
        name: 'ورد الختمة اليومي',
        description: 'تذكير يومي بمراجعة وقراءة ورد القرآن الكريم',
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
const TAJWEED_NOTIF_ID = 3001;
const KHATMA_NOTIF_ID = 3002;
const MAX_DHIKR_SCHEDULE = 60;

/**
 * Schedule OS-level daily exact prayer notifications with real bundled Muezzin audio
 * inside the standalone Android APK (fires even in another app or when app is closed).
 */
export async function scheduleNativePrayerNotifications(
  prayerData: PrayerTimesData | null,
  prayerModes: Record<Exclude<PrayerKey, 'Sunrise'>, AdhanMode>,
  adhanVoiceId: AdhanVoiceId = 'makkah'
): Promise<boolean> {
  const plugin = getPlugin();
  if (!plugin || !prayerData) return false;
  try {
    const ok = await ensureNativeNotificationReady();
    if (!ok) return false;

    await plugin.cancel({
      notifications: OBLIGATORY_PRAYERS.map((_, i) => ({ id: PRAYER_NOTIF_BASE_ID + i })),
    });

    const voice = getAdhanVoice(adhanVoiceId);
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
        largeBody: `الله أكبر، الله أكبر — حان الآن موعد صلاة ${prayerName} بتوقيت ${prayerData.cityName} بصوت ${voice.name}`,
        channelId: voice.channelId,
        sound: `${voice.rawResName}.mp3`,
        schedule: {
          on: { hour, minute },
          repeats: true,
          allowWhileIdle: true,
        },
        extra: { type: 'adhan', prayerKey: pKey, prayerName, voiceId: voice.id },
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
 * Schedule up to 60 exact repeating dhikr reminders natively in Android APK
 * with the exact chosen single-phrase MP3 sound bound to its notification channel.
 */
export async function scheduleNativeDhikrNotifications(
  enabled: boolean,
  intervalMin: number,
  phrases: string[],
  preferredVoiceId?: string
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
      const dv = pickDhikrAudioForPhrase(phrase, preferredVoiceId);
      notifications.push({
        id: DHIKR_NOTIF_BASE_ID + i,
        title: 'تذكير بالذِّكر والصلاة على النبي ﷺ',
        body: phrase,
        channelId: `aldeen-dhikr-${dv.id}`,
        sound: `${dv.rawResName}.mp3`,
        schedule: {
          at: new Date(nowMs + (i + 1) * safeMin * 60_000),
          allowWhileIdle: true,
        },
        extra: { type: 'dhikr', phrase, voiceId: dv.id },
      });
    }

    await plugin.schedule({ notifications });
    return true;
  } catch {
    return false;
  }
}

/**
 * Schedule daily Tajweed lesson notification inside the Android APK.
 */
export async function scheduleNativeTajweedNotification(
  enabled: boolean,
  timeHm: string
): Promise<boolean> {
  const plugin = getPlugin();
  if (!plugin) return false;
  try {
    await plugin.cancel({ notifications: [{ id: TAJWEED_NOTIF_ID }] });
    if (!enabled || !timeHm) return true;
    const ok = await ensureNativeNotificationReady();
    if (!ok) return false;
    const [hStr, mStr] = timeHm.slice(0, 5).split(':');
    const hour = Number(hStr);
    const minute = Number(mStr);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return false;

    await plugin.schedule({
      notifications: [
        {
          id: TAJWEED_NOTIF_ID,
          title: 'حان موعد درس التجويد اليومي',
          body: 'دقائق يسيرة مع المعلم التفاعلي لإتقان قراءة كتاب الله.',
          channelId: 'aldeen-tajweed',
          schedule: { on: { hour, minute }, repeats: true, allowWhileIdle: true },
          extra: { type: 'tajweed' },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Schedule daily Khatma reminder notification inside the Android APK.
 */
export async function scheduleNativeKhatmaNotification(
  enabled: boolean,
  timeHm: string
): Promise<boolean> {
  const plugin = getPlugin();
  if (!plugin) return false;
  try {
    await plugin.cancel({ notifications: [{ id: KHATMA_NOTIF_ID }] });
    if (!enabled || !timeHm) return true;
    const ok = await ensureNativeNotificationReady();
    if (!ok) return false;
    const [hStr, mStr] = timeHm.slice(0, 5).split(':');
    const hour = Number(hStr);
    const minute = Number(mStr);
    if (!Number.isFinite(hour) || !Number.isFinite(minute)) return false;

    await plugin.schedule({
      notifications: [
        {
          id: KHATMA_NOTIF_ID,
          title: 'موعد وردك اليومي من القرآن الكريم',
          body: 'لا تنسَ قراءة ورد اليوم في خطة ختمتك.',
          channelId: 'aldeen-khatma',
          schedule: { on: { hour, minute }, repeats: true, allowWhileIdle: true },
          extra: { type: 'khatma' },
        },
      ],
    });
    return true;
  } catch {
    return false;
  }
}

interface AldeenAndroidBridge {
  openNotificationSettings?: () => void;
  openExactAlarmSettings?: () => void;
  openBatterySettings?: () => void;
  openAutostartSettings?: () => void;
  openAppSettings?: () => void;
  checkSystemHealth?: () => string;
  syncPrayerBar?: (prayerJson: string) => void;
  syncAdhanSchedule?: (adhanJson: string) => void;
  syncDhikrSchedule?: (dhikrJson: string) => void;
  syncPinnedBars?: (barsJson: string) => void;
}

/**
 * Sync the persistent ongoing top status-bar notification on Android APK
 * showing the next prayer name & exact time (stays visible even when app is closed / after reboot).
 */
export function syncNativeOngoingPrayerBar(
  prayerData: PrayerTimesData | null,
  enabled = true
): boolean {
  const b = getAndroidBridge();
  if (!b?.syncPrayerBar || !prayerData) return false;
  try {
    const payload = {
      enabled,
      cityName: prayerData.cityName || 'القاهرة',
      timings: OBLIGATORY_PRAYERS.map((k) => ({
        key: k,
        name: PRAYER_LABELS[k],
        time: (prayerData.timings[k] || '').slice(0, 5),
      })),
    };
    b.syncPrayerBar(JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Sync native on-device Android AlarmManager Adhan schedule (plays full Adhan via
 * ForegroundService + MediaPlayer + optional spoken announcement even without WebView/internet).
 */
export function syncNativeAdhanConfig(
  prayerData: PrayerTimesData | null,
  opts: {
    notificationsEnabled: boolean;
    prayerModes: Record<Exclude<PrayerKey, 'Sunrise'>, AdhanMode>;
    adhanVoiceId: AdhanVoiceId;
    announcementEnabled: boolean;
    vibrationEnabled?: boolean;
  }
): boolean {
  const b = getAndroidBridge();
  if (!b?.syncAdhanSchedule || !prayerData) return false;
  try {
    const voice = getAdhanVoice(opts.adhanVoiceId);
    const payload = {
      enabled: Boolean(opts.notificationsEnabled),
      cityName: prayerData.cityName || 'القاهرة',
      voiceResName: voice.rawResName,
      voiceName: voice.name,
      announcementEnabled: Boolean(opts.announcementEnabled),
      vibrationEnabled: opts.vibrationEnabled !== false,
      prayers: OBLIGATORY_PRAYERS.map((k) => ({
        key: k,
        name: PRAYER_LABELS[k],
        time: (prayerData.timings[k] || '').slice(0, 5),
        mode: opts.prayerModes[k] || 'full',
        announceResName: `announce_${k.toLowerCase()}`,
      })),
    };
    b.syncAdhanSchedule(JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Sync native on-device Android AlarmManager Dhikr repeat schedule so reminders keep
 * firing even after swiping the app away from Recents, within [startTime, endTime].
 */
export function syncNativeDhikrConfig(opts: {
  enabled: boolean;
  intervalMin: number;
  repeats: number;
  phrases: string[];
  startTime: string;
  endTime: string;
  soundEnabled: boolean;
  vibrationEnabled?: boolean;
  preferredVoiceId?: string;
}): boolean {
  const b = getAndroidBridge();
  if (!b?.syncDhikrSchedule) return false;
  try {
    const cleanPhrases = opts.phrases.map((p) => p.trim()).filter(Boolean);
    const pool = cleanPhrases.length > 0 ? cleanPhrases : ['اللهم صلِّ على سيّدنا محمد'];
    const voiceItems = pool.map((phrase) => {
      const dv = pickDhikrAudioForPhrase(phrase, opts.preferredVoiceId);
      return {
        phrase,
        rawResName: dv.rawResName,
        voiceId: dv.id,
      };
    });
    const payload = {
      enabled: Boolean(opts.enabled),
      intervalMin: Math.max(1, Math.min(720, Math.round(opts.intervalMin || 10))),
      repeats: Math.max(1, Math.min(10, Math.round(opts.repeats || 1))),
      startTime: (opts.startTime || '07:00').slice(0, 5),
      endTime: (opts.endTime || '23:00').slice(0, 5),
      soundEnabled: Boolean(opts.soundEnabled),
      vibrationEnabled: opts.vibrationEnabled !== false,
      items: voiceItems,
    };
    b.syncDhikrSchedule(JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Sync both optional sticky status-bar notifications (Next Prayer Bar + Dhikr Reminder Bar).
 */
export function syncNativePinnedBars(opts: {
  prayerData: PrayerTimesData | null;
  pinnedPrayerBarEnabled: boolean;
  pinnedDhikrBarEnabled: boolean;
  dhikrPhrase: string;
}): boolean {
  const b = getAndroidBridge();
  if (!b?.syncPinnedBars) return false;
  try {
    const payload = {
      pinnedPrayerBarEnabled: Boolean(opts.pinnedPrayerBarEnabled),
      pinnedDhikrBarEnabled: Boolean(opts.pinnedDhikrBarEnabled),
      dhikrPhrase: (opts.dhikrPhrase || 'اللهم صلِّ على سيّدنا محمد').trim(),
      cityName: opts.prayerData?.cityName || 'القاهرة',
      timings: opts.prayerData
        ? OBLIGATORY_PRAYERS.map((k) => ({
            key: k,
            name: PRAYER_LABELS[k],
            time: (opts.prayerData!.timings[k] || '').slice(0, 5),
          }))
        : [],
    };
    b.syncPinnedBars(JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export interface AndroidPermissionHealth {
  isAndroidBridge: boolean;
  notificationsEnabled: boolean;
  canScheduleExactAlarms: boolean;
  micGranted: boolean;
  ignoringBattery: boolean;
  browserNotifState: 'granted' | 'denied' | 'default' | 'unsupported';
  browserMicState: 'granted' | 'denied' | 'prompt' | 'unknown';
}

export interface AiServerHealth {
  ok: boolean;
  hasKey: boolean;
  status: number;
  message: string;
}

function getAndroidBridge(): AldeenAndroidBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as { AldeenAndroid?: AldeenAndroidBridge }).AldeenAndroid;
  return bridge && typeof bridge === 'object' ? bridge : null;
}

export function hasAndroidSettingsBridge(): boolean {
  return Boolean(getAndroidBridge());
}

export function openAndroidNotificationSettings(): boolean {
  const b = getAndroidBridge();
  if (b?.openNotificationSettings) {
    try {
      b.openNotificationSettings();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function openAndroidExactAlarmSettings(): boolean {
  const b = getAndroidBridge();
  if (b?.openExactAlarmSettings) {
    try {
      b.openExactAlarmSettings();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function openAndroidBatterySettings(): boolean {
  const b = getAndroidBridge();
  if (b?.openBatterySettings) {
    try {
      b.openBatterySettings();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function openAndroidAutostartSettings(): boolean {
  const b = getAndroidBridge();
  if (b?.openAutostartSettings) {
    try {
      b.openAutostartSettings();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function openAndroidAppSettings(): boolean {
  const b = getAndroidBridge();
  if (b?.openAppSettings) {
    try {
      b.openAppSettings();
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function getAndroidPermissionHealth(): Promise<AndroidPermissionHealth> {
  const browserNotifState: AndroidPermissionHealth['browserNotifState'] =
    typeof window !== 'undefined' && 'Notification' in window
      ? Notification.permission
      : 'unsupported';

  let browserMicState: AndroidPermissionHealth['browserMicState'] = 'unknown';
  try {
    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      const p = await navigator.permissions.query({ name: 'microphone' as PermissionName });
      if (p.state === 'granted' || p.state === 'denied' || p.state === 'prompt') {
        browserMicState = p.state;
      }
    }
  } catch {
    browserMicState = 'unknown';
  }

  const bridge = getAndroidBridge();
  if (bridge?.checkSystemHealth) {
    try {
      const parsed = JSON.parse(bridge.checkSystemHealth()) as {
        notificationsEnabled?: boolean;
        canScheduleExactAlarms?: boolean;
        micGranted?: boolean;
        ignoringBattery?: boolean;
      };
      return {
        isAndroidBridge: true,
        notificationsEnabled: Boolean(parsed.notificationsEnabled),
        canScheduleExactAlarms: parsed.canScheduleExactAlarms !== false,
        micGranted: Boolean(parsed.micGranted),
        ignoringBattery: parsed.ignoringBattery !== false,
        browserNotifState,
        browserMicState,
      };
    } catch {
      // fall through to plugin/browser check
    }
  }

  // Fallback for native Capacitor builds without the custom bridge yet, or Web/PWA
  let notifOk = browserNotifState === 'granted';
  const plugin = getPlugin();
  if (plugin?.checkPermissions) {
    try {
      const res = await plugin.checkPermissions();
      notifOk = res?.display === 'granted';
    } catch {
      // keep browser state
    }
  }

  return {
    isAndroidBridge: false,
    notificationsEnabled: notifOk,
    canScheduleExactAlarms: true,
    micGranted: browserMicState === 'granted',
    ignoringBattery: true,
    browserNotifState,
    browserMicState,
  };
}

export async function requestMicrophonePermissionSafe(): Promise<'granted' | 'denied'> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return 'denied';
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return 'granted';
  } catch {
    return 'denied';
  }
}

export async function checkAiServerHealth(timeoutMs = 5500): Promise<AiServerHealth> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(apiUrl('/api/health'), {
      method: 'GET',
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!res.ok) {
      if (res.status === 404 && isNativeCapacitorApp()) {
        return {
          ok: false,
          hasKey: false,
          status: 404,
          message: 'خدمة الردود الذكية غير متاحة حاليًا — يمكنك استخدام الأسئلة المحلية والإعدادات بشكل طبيعي.',
        };
      }
      return {
        ok: false,
        hasKey: false,
        status: res.status,
        message: 'تعذر الوصول للخدمة حاليًا. حاول مرة أخرى بعد قليل.',
      };
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        hasKey: false,
        status: res.status,
        message: 'الخدمة غير متاحة مؤقتًا. حاول مرة أخرى بعد قليل.',
      };
    }
    const data = (await res.json()) as { ok?: boolean; hasKey?: boolean };
    if (data.ok && data.hasKey) {
      return {
        ok: true,
        hasKey: true,
        status: 200,
        message: 'متصل وجاهز للرد والصوت الفوري.',
      };
    }
    return {
      ok: Boolean(data.ok),
      hasKey: Boolean(data.hasKey),
      status: res.status,
      message: 'الخدمة متصلة لكن توجد مشكلة مؤقتة.',
    };
  } catch {
    return {
      ok: false,
      hasKey: false,
      status: 0,
      message: 'تعذر الاتصال بالخدمة حاليًا. تحقق من اتصالك بالإنترنت.',
    };
  } finally {
    window.clearTimeout(timer);
  }
}

