import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { ADHAN_BACKGROUNDS, ADHAN_VOICES } from '../data/adhanConfig';
import { APP_ASSETS } from '../data/assets';
import { REAL_DHIKR_VOICES } from '../data/dhikrVoices';
import { prefetchSpeech, SALAWAT_STYLE, unlockAudioPlayback } from '../services/fastSpeech';
import { fetchMushafPage } from '../services/quranService';

const CORE_DATA_READY_KEY = 'aldeen_core_data_ready_v2';
const AUDIO_CACHE_NAME = 'aldeen-quran-audio-v1';
const ASSETS_CACHE_NAME = 'aldeen-core-assets-v1';
const MINSHAWI_FATIHAH_AUDIO = '/audio/minshawi-fatihah-nahawand.mp3';

// 28 key Quran pages: Al-Fatihah, Al-Baqarah start, Ayat al-Kursi, Yasin, Al-Mulk, and all of Juz Amma (582..604)
const CORE_QURAN_PAGES = [
  1, 2, 42, 440, 562,
  ...Array.from({ length: 23 }, (_, i) => 582 + i),
];

export function isCoreDataReady(): boolean {
  try {
    return localStorage.getItem(CORE_DATA_READY_KEY) === 'true';
  } catch {
    return false;
  }
}

export function DataDownloadGate({ onComplete }: { onComplete: () => void }) {
  const [downloading, setDownloading] = useState(false);
  const [progressCount, setProgressCount] = useState(0);
  const totalCount =
    1 + // visual assets & Adhan images
    ADHAN_VOICES.length + // all 4 real human Adhan MP3s
    1 + // exact single-phrase Dhikr MP3 bundle (8 files)
    1 + // Al-Minshawi Al-Fatihah Mujawwad Nahawand MP3
    CORE_QURAN_PAGES.length + // 28 Quran pages
    1; // warm Arabic AI speech cache
  const [statusLabel, setStatusLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [finished, setFinished] = useState(false);

  const startDownload = async () => {
    unlockAudioPlayback();
    setErrorMsg('');
    if (!navigator.onLine) {
      setErrorMsg('لا يوجد اتصال بالإنترنت حاليًا. يرجى الاتصال بالإنترنت ثم إعادة الضغط على «تنزيل البيانات».');
      return;
    }

    setDownloading(true);
    let done = 0;
    const bump = (label: string) => {
      done += 1;
      setProgressCount(done);
      setStatusLabel(label);
    };

    try {
      // 1. Pre-cache app icon + all 4 sacred/nature Adhan background images
      setStatusLabel('جارٍ حفظ صور الكعبة والمناظر الطبيعية للأذان...');
      if ('caches' in window) {
        try {
          const assetCache = await caches.open(ASSETS_CACHE_NAME);
          await Promise.allSettled([
            assetCache.add(APP_ASSETS.appIcon),
            assetCache.add(APP_ASSETS.heroMosque),
            assetCache.add(APP_ASSETS.goalQuranStand),
            assetCache.add(APP_ASSETS.infoMosqueSunset),
            assetCache.add(APP_ASSETS.quranBanner),
            ...ADHAN_BACKGROUNDS.map((b) => assetCache.add(b.url)),
          ]);
        } catch {
          // continue cleanly
        }
      }
      bump('تم حفظ صور الكعبة والمسجد والأذان');

      // 2. Pre-cache all 4 real human Adhan MP3 files for 0ms offline playback
      if ('caches' in window) {
        const audioCache = await caches.open(AUDIO_CACHE_NAME);
        for (const voice of ADHAN_VOICES) {
          setStatusLabel(`جارٍ تنزيل ${voice.name}...`);
          const res = await fetch(voice.url);
          if (!res.ok) {
            throw new Error(`تعذر تنزيل ${voice.name} الآن، يرجى المحاولة مرة أخرى.`);
          }
          const blob = await res.blob();
          if (blob.size < 10000) {
            throw new Error(`ملف ${voice.name} غير مكتمل.`);
          }
          await audioCache.put(
            voice.url,
            new Response(blob, { headers: { 'Content-Type': 'audio/mpeg' } })
          );
          bump(`تم حفظ ${voice.name} للعمل فورًا دون إنترنت`);
        }

        // 2b. Pre-cache all mosque-style & reverent Dhikr MP3s
        setStatusLabel(`جارٍ حفظ أصوات الذِّكر والصلاة على النبي (${REAL_DHIKR_VOICES.length} مقطعًا)...`);
        await Promise.allSettled(
          REAL_DHIKR_VOICES.map(async (dv) => {
            try {
              const dr = await fetch(dv.url);
              if (dr.ok) {
                const db = await dr.blob();
                await audioCache.put(
                  dv.url,
                  new Response(db, { headers: { 'Content-Type': 'audio/mpeg' } })
                );
              }
            } catch {
              // continue
            }
          })
        );
        bump('تم حفظ أصوات الذِّكر الدقيقة للعمل بدون نت');

        // 3. Pre-cache extracted Al-Minshawi Al-Fatihah Mujawwad Nahawand MP3
        setStatusLabel('جارٍ تنزيل تلاوة سورة الفاتحة المجودة (المنشاوي — نهاوند)...');
        const fatihahRes = await fetch(MINSHAWI_FATIHAH_AUDIO);
        if (!fatihahRes.ok) {
          throw new Error('تعذر تنزيل تلاوة الفاتحة الأساسية.');
        }
        const fBlob = await fatihahRes.blob();
        await audioCache.put(
          MINSHAWI_FATIHAH_AUDIO,
          new Response(fBlob, { headers: { 'Content-Type': 'audio/mpeg' } })
        );
        bump('تم حفظ تلاوة الفاتحة المجودة بنجاح');
      } else {
        for (let i = 0; i < ADHAN_VOICES.length + 2; i++) {
          bump('تم تهيئة الصوتيات الأساسية');
        }
      }

      // 4. Pre-cache 28 real Quran pages
      let cachedPages = 0;
      const batchSize = 4;
      for (let i = 0; i < CORE_QURAN_PAGES.length; i += batchSize) {
        const batch = CORE_QURAN_PAGES.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (pageNum) => {
            try {
              await fetchMushafPage(pageNum);
            } catch {
              await fetchMushafPage(pageNum);
            }
            cachedPages += 1;
            bump(`جارٍ حفظ صفحات المصحف الكريم (${cachedPages} / ${CORE_QURAN_PAGES.length})...`);
          })
        );
      }

      // 5. Warm device Arabic speech voices + pre-cache core Salawat phrase so repeated voice starts instantly
      setStatusLabel('جارٍ تجهيز الصوت الذكي السريع...');
      try {
        window.speechSynthesis?.getVoices?.();
        await Promise.race([
          prefetchSpeech('اللهم صلِّ وسلّم على سيّدنا محمد', {
            voice: 'Charon',
            style: SALAWAT_STYLE,
          }),
          new Promise((r) => setTimeout(r, 4500)),
        ]);
      } catch {
        // non-fatal if rate-limited
      }
      bump('تم تجهيز الصوت الذكي والتلاوات بنجاح');

      try {
        localStorage.setItem(CORE_DATA_READY_KEY, 'true');
      } catch {
        // ignore quota errors
      }
      setFinished(true);
      setStatusLabel('اكتمل تنزيل جميع البيانات الأساسية! جارٍ فتح التطبيق...');
      window.setTimeout(() => onComplete(), 800);
    } catch (e) {
      setErrorMsg(
        e instanceof Error
          ? e.message
          : 'حدث خطأ أثناء التنزيل. يرجى التأكد من الاتصال بالإنترنت والمحاولة مرة أخرى.'
      );
    } finally {
      setDownloading(false);
    }
  };

  const pct = Math.min(100, Math.round((progressCount / totalCount) * 100));

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[100] min-h-[100dvh] w-full bg-gradient-to-b from-[#040F1E] via-[#071A31] to-[#040F1E] text-white flex flex-col items-center justify-center p-6 islamic-geo-bg overflow-y-auto"
    >
      <div className="w-full max-w-md rounded-3xl navy-glass-card p-6 sm:p-8 space-y-5 text-center my-auto">
        <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-[#E6C677] mx-auto shadow-lg">
          <img
            src={APP_ASSETS.appIcon}
            alt="الدين الإسلامي"
            className="w-full h-full object-cover"
          />
        </div>

        <div className="space-y-2">
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-[#F3D992]">
            تنزيل حزمة البيانات والصوتيات
          </h1>
          <p className="text-xs sm:text-sm text-white/85 leading-7">
            تُحفظ هذه البيانات مرة واحدة لتعمل أصوات الأذان وأصوات الذكر الدقيقة وصفحات المصحف والصور فورًا دون تأخير أو تقطيع حتى بدون إنترنت.
          </p>
        </div>

        <div className="rounded-2xl bg-[#040F1E]/60 border border-[#E6C677]/30 p-4 text-right space-y-2.5 text-xs sm:text-sm text-white/90">
          <div className="flex items-center gap-2.5">
            <Volume2 className="w-4 h-4 text-[#F3D992] shrink-0" />
            <span>٤ أصوات أذان حقيقية + {REAL_DHIKR_VOICES.length} مقطع ذكر وصلاة على النبي</span>
          </div>
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-[#F3D992] shrink-0" />
            <span>صفحات المصحف الأساسية وجزء عمّ (28 صفحة) + فاتحة المنشاوي</span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[#F3D992] shrink-0" />
            <span>صور الكعبة والطبيعة للأذان + تجهيز صوت الذكاء الاصطناعي</span>
          </div>
        </div>

        {(downloading || progressCount > 0 || finished) && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-[#F3D992] font-semibold tabular-nums">
              <span>{progressCount} / {totalCount}</span>
              <span>{pct}%</span>
            </div>
            <div className="w-full h-3 rounded-full bg-white/15 overflow-hidden">
              <div
                className="h-full bg-gradient-to-l from-[#F3D992] to-[#C8A24D] transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
            {statusLabel && <p className="text-xs text-white/80">{statusLabel}</p>}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-red-950/60 border border-red-400/40 p-3 text-xs text-red-200 flex items-start gap-2 text-right leading-6">
            <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        <button
          type="button"
          disabled={downloading || finished}
          onClick={startDownload}
          className="w-full min-h-[52px] rounded-2xl bg-gradient-to-l from-[#F3D992] via-[#E6C677] to-[#C8A24D] text-[#061527] text-base font-bold flex items-center justify-center gap-2 shadow-lg hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer disabled:opacity-70"
        >
          {finished ? (
            <>
              <CheckCircle2 className="w-5 h-5" />
              <span>تم التنزيل بنجاح!</span>
            </>
          ) : downloading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>جارٍ تنزيل البيانات...</span>
            </>
          ) : errorMsg ? (
            <>
              <RefreshCw className="w-5 h-5" />
              <span>إعادة محاولة التنزيل</span>
            </>
          ) : (
            <>
              <Download className="w-5 h-5" />
              <span>تنزيل البيانات الآن للدخول</span>
            </>
          )}
        </button>

        <p className="text-[11px] text-white/60 leading-5">
          حجم الحزمة الإجمالي حوالي 10 ميجابايت فقط. تنويه أمانة: الردود الجديدة تمامًا في «اسأل الشيخ» يُحمَّل صوتها فورًا قبل عرضها لتعمل بسلاسة دون تأخير.
        </p>
      </div>
    </div>
  );
}
