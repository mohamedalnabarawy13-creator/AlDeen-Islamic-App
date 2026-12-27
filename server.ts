import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const SHEIKH_SYSTEM_INSTRUCTION = `أنت مساعد علمي إسلامي متخصص وموثوق داخل تطبيق «الدين الإسلامي».
التزم التزامًا صارمًا بالضوابط التالية:
1. تحدث بعربية سليمة واضحة ومطمئنة، واجب المستخدم بنفس لهجته (اللهجة المصرية المهذبة أو العربية الفصحى) حسب ما يختاره أو يسأل به.
2. لا تختلق أي آية قرآنية أو حديث نبوي أو سبب نزول أو رقم حديث أو فتوى أو قول عالم مطلقًا.
3. إذا ذكرت آية قرآنية، فاكتبها بدقة بين قوسي المصحف ﴿...﴾ واذكر اسم السورة ورقم الآية بين قوسين مربعين [سورة ...: رقم].
4. إذا ذكرت حديثًا، فاكتبه بين علامتي تنصيص «...» واذكر مصدره ودرجته بين قوسين مربعين [صحيح البخاري] أو [صحيح مسلم] مثلًا، ولا تنسب كلامًا للنبي ﷺ دون توثيق.
5. في المسائل الفقهية الخلافية، اعرض أهم الأقوال المعتبرة بأمانة وإنصاف ولا تقدّم رأيًا واحدًا على أنه إجماع.
6. إذا كنت غير متأكد من نص أو حكم، فقل بوضوح: «لا أعلم» أو «يُنصح بمراجعة دار الإفتاء أو عالم متخصص».
7. تجنب الإفتاء القاطع في القضايا الشخصية المعقدة (مثل الطلاق والمواريث الدقيقة والقضايا القضائية).
8. قاعدة تنسيق صارمة جدًا: يُمنع منعًا باتًا استخدام أي رموز تنسيق مثل ** أو * أو # أو ## أو ### أو _ أو \` أو الشرطات - في بداية السطور. اكتب نصًا عربيًا صافيًا تمامًا، واجعل العناوين القصيرة على سطر مستقل ينتهي بنقطتين : مثل (الحكم الشرعي:) أو (الخلاصة:) أو (الأدلة:) أو (خطوات العمل:)، واستخدم الترقيم العربي البسيط مثل (1. ) فقط عند الحاجة.`;

interface UserProfileInput {
  name?: string;
  age?: number | null;
  gender?: 'male' | 'female' | '' | string;
}

function buildUserProfileHint(profile?: UserProfileInput): string {
  if (!profile) return '';
  const parts: string[] = [];
  const cleanName = typeof profile.name === 'string' ? profile.name.trim().slice(0, 40) : '';
  if (cleanName) {
    parts.push(`اسم المستخدم: ${cleanName}. ناده باسمه بلطف في بداية الرد أو عند المخاطبة المباشرة (مثل: يا ${cleanName}).`);
  }
  if (profile.gender === 'male') {
    parts.push('النوع: ذكر، فخاطبه بصيغة المذكر السليمة.');
  } else if (profile.gender === 'female') {
    parts.push('النوع: أنثى، فخاطبها بصيغة المؤنث السليمة.');
  }
  const ageNum = typeof profile.age === 'number' && Number.isFinite(profile.age) ? profile.age : null;
  if (ageNum && ageNum >= 5 && ageNum <= 110) {
    if (ageNum < 13) {
      parts.push(`العمر: ${ageNum} سنة (طفل/ناشئ). استخدم لغة شديدة البساطة واللطف وأمثلة قريبة من عالمه.`);
    } else if (ageNum < 18) {
      parts.push(`العمر: ${ageNum} سنة (شاب/ناشئ). خاطبه بأسلوب واضح ومشجع ومحترم قريب من الشباب.`);
    } else if (ageNum <= 35) {
      parts.push(`العمر: ${ageNum} سنة (شاب بالغ). خاطبه بأسلوب عملي وواضح ومباشر.`);
    } else if (ageNum <= 55) {
      parts.push(`العمر: ${ageNum} سنة. خاطبه بأسلوب متزن وهادئ وعميق.`);
    } else {
      parts.push(`العمر: ${ageNum} سنة. خاطبه بوقار وتقدير ولطف ووضوح.`);
    }
  }
  return parts.length ? `\nمعلومات المستخدم للتخصيص:\n${parts.join('\n')}` : '';
}

const app = express();
app.use(express.json({ limit: '15mb' }));

function requireApiKey(res: Response): boolean {
  if (!process.env.GEMINI_API_KEY) {
    res.status(503).json({
      error: 'خدمة الذكاء الاصطناعي غير مهيأة حاليًا على الخادم.',
    });
    return false;
  }
  return true;
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return { status: 403, message: 'تعذر التحقق من مفتاح الخدمة، يرجى التحقق من الإعدادات.' };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return { status: 429, message: 'تم تجاوز حد الطلبات المؤقت، يرجى المحاولة بعد قليل.' };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return { status: 404, message: 'النموذج المطلوب غير متاح حاليًا.' };
  }
  return { status: 500, message: 'حدث خطأ أثناء معالجة طلبك، يرجى المحاولة مرة أخرى.' };
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true, hasKey: Boolean(process.env.GEMINI_API_KEY) });
});

// 1. Ask the Sheikh (FAST SSE Streaming with Gemini Helium minimal thinking)
app.post('/api/sheikh/chat', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;
  try {
    const { messages, style, dialect, userProfile } = req.body as {
      messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
      style?: 'simple' | 'detailed';
      dialect?: 'egyptian' | 'fusha' | 'auto';
      userProfile?: UserProfileInput;
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'يرجى كتابة سؤالك أولًا.' });
      return;
    }

    const isDetailed = style === 'detailed';
    const styleHint = isDetailed
      ? 'الأسلوب المطلوب: بالتفصيل والأدلة. اشرح المسألة بوضوح منظم، واذكر الأدلة الصحيحة من القرآن ﴿...﴾ والسنة «...» مع مصادرها [المصدر]، وبيّن أقوال العلماء والمذاهب المعتبرة إن وُجد خلاف، واختم بسطر عنوانه (الخلاصة:). بدون أي رموز تنسيق مثل ** أو # أو *.'
      : 'الأسلوب المطلوب: بسيط ومباشر وسريع القراءة. أجب باختصار واضح ولطيف في فقرة أو فقرتين قصيرتين سهلتين دون إطالة أو حشو، مع الحفاظ على الأمانة العلمية. بدون أي رموز تنسيق مثل ** أو # أو *.';

    const dialectHints: Record<string, string> = {
      egyptian: 'استخدم لهجة مصرية مهذبة ومحببة وقريبة من الناس، مع إبقاء نصوص القرآن والحديث كما هي بالفصحى.',
      fusha: 'استخدم لغة عربية فصحى ميسّرة وواضحة.',
      auto: 'أجب بنفس أسلوب ولهجة سؤال المستخدم.',
    };

    const dynamicInstruction = `${SHEIKH_SYSTEM_INSTRUCTION}\n${styleHint}\n${dialectHints[dialect || 'auto'] || ''}${buildUserProfileHint(userProfile)}`;

    const historyBlocks = messages.slice(-10).map((m) => {
      if (m.role === 'user') {
        return {
          type: 'user_input' as const,
          content: [{ type: 'text' as const, text: String(m.content || '').slice(0, 3500) }],
        };
      }
      return {
        type: 'model_output' as const,
        content: [{ type: 'text' as const, text: String(m.content || '').slice(0, 5000) }],
      };
    });

    // Stream tokens immediately via SSE for instant ChatGPT/Gemini-like speed
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const stream = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: historyBlocks,
      system_instruction: dynamicInstruction,
      generation_config: { thinking_level: 'minimal' },
      stream: true,
      store: false,
    });

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) clientClosed = true;
    });

    for await (const event of stream) {
      if (clientClosed) break;
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        res.write(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`);
      }
    }

    if (!clientClosed) {
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    }
  } catch (err) {
    console.error('[sheikh/chat] error:', err);
    const { status, message } = formatGeminiError(err);
    if (!res.headersSent) {
      res.status(status).json({ error: message });
    } else {
      res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
      res.end();
    }
  }
});

// 2. Tajweed "لم أفهم" simplified explanation
app.post('/api/tajweed/explain', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;
  try {
    const { lessonTitle, selectedText, lessonContent } = req.body as {
      lessonTitle?: string;
      selectedText?: string;
      lessonContent?: string;
    };

    if (!selectedText || !selectedText.trim()) {
      res.status(400).json({ error: 'يرجى تحديد الجزء الذي تريد تبسيطه.' });
      return;
    }

    const prompt = `الدرس: ${lessonTitle || 'درس تجويد'}\n` +
      `الجزء الذي حدده الطالب وقال "لم أفهم": "${selectedText.trim()}"\n` +
      `سياق الدرس: ${(lessonContent || '').slice(0, 1500)}\n\n` +
      `اشرح هذا الجزء بأسلوب شديد البساطة والوضوح لطالب مبتدئ في التجويد:\n` +
      `1. المعنى البسيط جدًا بجملة أو جملتين.\n` +
      `2. كيف تنطقه عمليًا (موضع اللسان أو الشفتين أو الغنة أو المد).\n` +
      `3. ثلاثة أمثلة قرآنية صحيحة مشهورة وموثقة مع توضيح موضع الحكم فيها.\n` +
      `4. نصيحة سريعة لتجنب الخطأ الشائع.\n` +
      `لا تختلق أمثلة غير موجودة في القرآن الكريم.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      system_instruction: SHEIKH_SYSTEM_INSTRUCTION,
      generation_config: { thinking_level: 'minimal' },
      store: false,
    });

    res.json({ explanation: interaction.output_text || '' });
  } catch (err) {
    console.error('[tajweed/explain] error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 3. Semantic search for Duas & Hadith based on user's natural language feeling/situation
app.post('/api/search/spiritual', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;
  try {
    const { query, scope } = req.body as { query?: string; scope?: 'dua' | 'hadith' };
    if (!query || !query.trim()) {
      res.status(400).json({ error: 'يرجى كتابة ما تشعر به أو تبحث عنه.' });
      return;
    }

    const isDua = scope !== 'hadith';
    const prompt = isDua
      ? `يبحث المستخدم عن دعاء أو ذكر مناسب لهذه الحالة أو المشكلة: "${query.trim()}".
أعد قائمة JSON فيها 3 إلى 5 أدعية أو أذكار موثقة ومناسبة فعلًا مع بيان سبب مناسبتها.
اشترط الدقة التامة: ميّز بوضوح بين "مأثور من القرآن" و"مأثور من السنة" و"دعاء عام". لا تنسب دعاءً للنبي ﷺ إلا بثبوت صحيح.`
      : `يبحث المستخدم عن أحاديث نبوية مرتبطة بهذا الموضوع أو الموقف: "${query.trim()}".
أعد قائمة JSON فيها 3 إلى 5 أحاديث نبوية صحيحة أو حسنة ثابتة ومشهورة فقط، مع الراوي والمصدر والدرجة وشرح سبب مناسبتها. لا تختلق حديثًا أو رقمًا.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      system_instruction: SHEIKH_SYSTEM_INSTRUCTION,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            intro: { type: 'string' },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  text: { type: 'string' },
                  source: { type: 'string' },
                  authenticity: { type: 'string' },
                  reason: { type: 'string' },
                },
                required: ['title', 'text', 'source', 'authenticity', 'reason'],
              },
            },
          },
          required: ['intro', 'items'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{"intro":"","items":[]}');
    res.json(parsed);
  } catch (err) {
    console.error('[search/spiritual] error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 4. Structured "About Surah" scholarly card (honestly distinguishes confirmed vs disputed reports)
app.post('/api/quran/about-surah', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;
  try {
    const { surahNumber, surahName, revelationType, ayahCount } = req.body as {
      surahNumber?: number;
      surahName?: string;
      revelationType?: string;
      ayahCount?: number;
    };

    if (!surahNumber || !surahName) {
      res.status(400).json({ error: 'بيانات السورة غير مكتملة.' });
      return;
    }

    const prompt = `اكتب بطاقة علمية موثقة باللغة العربية عن سورة ${surahName} (رقمها ${surahNumber}، ${revelationType === 'Meccan' ? 'مكية' : 'مدنية'}، عدد آياتها ${ayahCount || 'المعروف'}).
التزم بالأمانة العلمية التامة: لا تختلق سبب نزول، وميّز بوضوح بين أسباب النزول الثابتة والروايات المختلف فيها، وإذا لم يثبت سبب نزول محدد فاذكر ذلك صراحة.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      system_instruction: SHEIKH_SYSTEM_INSTRUCTION,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            namingReason: { type: 'string' },
            contextOfRevelation: { type: 'string' },
            mainTopics: { type: 'array', items: { type: 'string' } },
            confirmedReasons: { type: 'string' },
            disputedReports: { type: 'string' },
            storiesInSurah: { type: 'array', items: { type: 'string' } },
            keyRulingsAndMeanings: { type: 'array', items: { type: 'string' } },
            lessonsLearned: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'namingReason',
            'contextOfRevelation',
            'mainTopics',
            'confirmedReasons',
            'disputedReports',
            'storiesInSurah',
            'keyRulingsAndMeanings',
            'lessonsLearned',
          ],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    console.error('[quran/about-surah] error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 5. Text-to-Speech via Gemini 3.8 Flash Lite TTS (warm, natural human Arabic voice)
const ALLOWED_TTS_VOICES = new Set(['Charon', 'Kore', 'Puck', 'Fenrir', 'Zephyr']);

app.post('/api/audio/tts', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;
  try {
    const { text, voice, style } = req.body as {
      text?: string;
      voice?: string;
      style?: string;
    };
    const cleanText = String(text || '')
      .replace(/[#*_`>]/g, ' ')
      .replace(/[﴿﴾«»[\]]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1500);

    if (!cleanText) {
      res.status(400).json({ error: 'لا يوجد نص لقراءته صوتيًا.' });
      return;
    }

    const safeVoice = voice && ALLOWED_TTS_VOICES.has(voice) ? voice : 'Charon';
    const safeStyle =
      typeof style === 'string' && style.trim()
        ? style.trim().slice(0, 260)
        : 'Warm, serene, deeply respectful, natural human Arabic voice with clear classical pronunciation for Quran and Hadith, smooth gentle cadence, never robotic.';

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: cleanText,
          annotations: [
            {
              type: 'speech_metadata',
              style: safeStyle,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: 'ar-EG',
            voice: safeVoice,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      res.status(502).json({ error: 'تعذر توليد الصوت حاليًا.' });
      return;
    }

    res.json({ audioBase64: audio.data, mimeType: audio.mime_type || 'audio/wav' });
  } catch (err) {
    console.error('[audio/tts] error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 5b. Interactive Story & Seerah Narrator (returns calm segmented storytelling personalized by name/age/gender)
app.post('/api/stories/narrate', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;
  try {
    const { query, storyTitle, storyContent, storyLesson, storySource, userProfile } = req.body as {
      query?: string;
      storyTitle?: string;
      storyContent?: string;
      storyLesson?: string;
      storySource?: string;
      userProfile?: UserProfileInput;
    };

    const topic = (storyTitle || query || '').trim();
    if (!topic) {
      res.status(400).json({ error: 'يرجى كتابة اسم القصة أو اختيارها أولًا.' });
      return;
    }

    const userName = typeof userProfile?.name === 'string' && userProfile.name.trim()
      ? userProfile.name.trim().slice(0, 40)
      : '';
    const isFemale = userProfile?.gender === 'female';
    const askTemplate = userName
      ? (isFemale ? `فاهمة لغاية دلوقتي يا ${userName}؟ لو تحبي نكمل اضغطي نكمل.` : `فاهم لغاية دلوقتي يا ${userName}؟ لو تحب نكمل اضغط نكمل.`)
      : 'فاهم لغاية دلوقتي؟ لو تحب نكمل اضغط نكمل.';

    const prompt = storyContent
      ? `أنت راوي قصص إسلامي حنون وهادئ يروي القصة صوتيًا للمستمع.
القصة: "${topic}"
النص المرجعي: ${storyContent.slice(0, 2000)}
الدرس المستفاد: ${storyLesson || ''}
المصدر: ${storySource || ''}
قسّم القصة إلى 3 أو 4 أجزاء قصيرة مشوّقة وواضحة ومناسبة للسمع الهادئ (كل جزء من 55 إلى 95 كلمة فقط).
لا تستخدم أي رموز تنسيق مثل ** أو # أو *.
اختم كل جزء بسؤال لطيف يتأكد من الفهم بصيغة قريبة من: "${askTemplate}"، وفي الجزء الأخير اختم بالدرس المستفاد وكلمة ودودة.`
      : `أنت راوي قصص إسلامي وسيرة نبوية موثوق وحنون يروي القصة صوتيًا للمستمع.
يبحث المستمع عن قصة أو حدث: "${topic}".
اروِ القصة الموثقة فقط (من القرآن الكريم أو السنة الصحيحة أو كتب السيرة المعتمدة دون اختلاق أحداث غير ثابتة).
قسّمها إلى 4 أجزاء قصيرة مشوّقة وهادئة وسهلة الفهم للسمع (كل جزء من 55 إلى 95 كلمة فقط).
لا تستخدم أي رموز تنسيق مثل ** أو # أو *.
في نهاية كل جزء اكتب سؤال متابعة لطيف بصيغة قريبة من: "${askTemplate}".
اذكر المصدر الموثق بدقة في حقل source.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      system_instruction: `${SHEIKH_SYSTEM_INSTRUCTION}\nتحدث بأسلوب الراوي القصصي المصري الهادئ المهذب أو الفصحى السهلة المفهومة لكل الأعمار، مع إبقاء الآيات والأحاديث صحيحة بالفصحى.${buildUserProfileHint(userProfile)}`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            categoryLabel: { type: 'string' },
            source: { type: 'string' },
            lesson: { type: 'string' },
            segments: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  partTitle: { type: 'string' },
                  narration: { type: 'string' },
                  checkQuestion: { type: 'string' },
                },
                required: ['partTitle', 'narration', 'checkQuestion'],
              },
            },
          },
          required: ['title', 'categoryLabel', 'source', 'lesson', 'segments'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    if (!parsed.segments || !Array.isArray(parsed.segments) || parsed.segments.length === 0) {
      res.status(502).json({ error: 'تعذر تجهيز القصة حاليًا، يرجى المحاولة مرة أخرى.' });
      return;
    }
    res.json(parsed);
  } catch (err) {
    console.error('[stories/narrate] error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 6. Audio Transcription for Quran Memorization Check (Gemini 3.5 Transcribe)
app.post('/api/audio/transcribe-memorization', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;
  try {
    const { audioBase64, mimeType } = req.body as { audioBase64?: string; mimeType?: string };
    if (!audioBase64) {
      res.status(400).json({ error: 'لم يتم إرسال أي تسجيل صوتي.' });
      return;
    }

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: mimeType || 'audio/webm',
        },
        {
          type: 'text',
          text: 'فرّغ التلاوة العربية القرآنية المسموعة نصًا عربيًا دقيقًا دون إضافة أي تعليقات أو شروح.',
        },
      ],
      store: false,
    });

    res.json({ transcript: (interaction.output_text || '').trim() });
  } catch (err) {
    console.error('[audio/transcribe] error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 7. Create a meaningful Islamic lesson story from the user's real-life situation today
app.post('/api/stories/from-situation', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;
  try {
    const { situation, userProfile } = req.body as {
      situation?: string;
      userProfile?: UserProfileInput;
    };

    const cleanSituation = String(situation || '').trim().slice(0, 1200);
    if (!cleanSituation) {
      res.status(400).json({ error: 'من فضلك اكتب الموقف الذي حصل معك اليوم أولًا.' });
      return;
    }

    const userName = typeof userProfile?.name === 'string' && userProfile.name.trim()
      ? userProfile.name.trim().slice(0, 40)
      : '';
    const isFemale = userProfile?.gender === 'female';
    const askTemplate = userName
      ? (isFemale ? `فاهمة يا ${userName}؟ لو تحبي نكمل اضغطي نكمل.` : `فاهم يا ${userName}؟ لو تحب نكمل اضغط نكمل.`)
      : 'فاهم لغاية دلوقتي؟ لو تحب نكمل اضغط نكمل.';

    const prompt = `كتب المستخدم موقفًا حدث معه اليوم أو شعورًا يمر به:
"${cleanSituation}"

ابتكر أو استلهم قصة تربوية دافئة وقريبة من القلب (أو اربطها بموقف صحيح موثق من السيرة أو قصص الصالحين دون اختلاق حديث أو آية).
قسّم القصة إلى 3 أو 4 أجزاء قصيرة مشوّقة مناسبة للعرض والقراءة الصوتية كلمةً بكلمة (كل جزء 45 إلى 75 كلمة).
ممنوع استخدام أي رموز تنسيق مثل ** أو # أو *.
اختم كل جزء قبل الأخير بسؤال متابعة لطيف بصيغة قريبة من: "${askTemplate}".
وفي الجزء الأخير اختم بكلمة: النهاية. وأضف درسًا عمليًا مشجعًا للمستخدم في حقل lesson.
ضع في حقل source بيانًا صريحًا إن كانت قصة تأملية مستلهمة من القيم الإسلامية أم مستندة لمصدر موثق.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      system_instruction: `${SHEIKH_SYSTEM_INSTRUCTION}\nتحدث بدفء وهدوء وبلهجة مصرية مهذبة واضحة أو فصحى ميسّرة تناسب عمر المستخدم.${buildUserProfileHint(userProfile)}`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            categoryLabel: { type: 'string' },
            source: { type: 'string' },
            lesson: { type: 'string' },
            ending: { type: 'string' },
            segments: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  partTitle: { type: 'string' },
                  narration: { type: 'string' },
                  checkQuestion: { type: 'string' },
                },
                required: ['partTitle', 'narration', 'checkQuestion'],
              },
            },
          },
          required: ['title', 'categoryLabel', 'source', 'lesson', 'ending', 'segments'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    if (!parsed.segments || !Array.isArray(parsed.segments) || parsed.segments.length === 0) {
      res.status(502).json({ error: 'تعذر تجهيز القصة من موقفك حاليًا.' });
      return;
    }
    res.json({ ...parsed, ending: parsed.ending || 'النهاية' });
  } catch (err) {
    console.error('[stories/from-situation] error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 8. Daily Interactive Tajweed Tutor (returns short spoken teacher chunks + simple fallback)
app.post('/api/tajweed/daily-tutor', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;
  try {
    const { lessonTitle, lessonSummary, targetAyah, rulePoint, userProfile } = req.body as {
      lessonTitle?: string;
      lessonSummary?: string;
      targetAyah?: string;
      rulePoint?: string;
      userProfile?: UserProfileInput;
    };

    if (!lessonTitle) {
      res.status(400).json({ error: 'بيانات درس التجويد ناقصة.' });
      return;
    }

    const userName = typeof userProfile?.name === 'string' && userProfile.name.trim()
      ? userProfile.name.trim().slice(0, 40)
      : '';
    const isFemale = userProfile?.gender === 'female';
    const checkMsg = userName
      ? (isFemale ? `فاهمة الحتة دي يا ${userName} ولا نكمّل؟` : `فاهم الحتة دي يا ${userName} ولا نكمّل؟`)
      : 'فاهم الجزء ده ولا نكمّل؟';

    const prompt = `أنت معلم تجويد ودود وهادئ تتحدث مباشرة وجهاً لوجه مع طالب في درس يومي قصير.
عنوان الدرس: ${lessonTitle}
ملخص القاعدة: ${lessonSummary || ''}
الآية التطبيقية: ${targetAyah || ''}
موضع الحكم: ${rulePoint || ''}

قسّم شرحك إلى 3 مقاطع قصيرة جدًا (كل مقطع 28 إلى 50 كلمة) كأنك تتكلم معه بلطف:
1. المقطع الأول: ترحيب سريع وفكرة القاعدة ببساطة.
2. المقطع الثاني: كيف تنطقها عمليًا باللسان أو الشفتين أو الغنة أو المد.
3. المقطع الثالث: التطبيق على الآية وموضع الحرف/الكلمة بالتحديد.
لكل مقطع اكتب:
- partTitle (عنوان قصير)
- spokenText (كلام مباشر بدون أي رموز تنسيق مثل ** أو # أو *)
- checkQuestion (مثال: "${checkMsg}")
- simpleFallback (شرح أبسط جدًا بمثال حياتي قريب لو ضغط الطالب "مش فاهم" — من 25 إلى 45 كلمة بدون رموز).`;

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      system_instruction: `${SHEIKH_SYSTEM_INSTRUCTION}\nتحدث بلهجة مصرية دافئة وبسيطة ومشجعة كمعلم قرآن حنون، مع إبقاء الآيات سليمة بالفصحى.${buildUserProfileHint(userProfile)}`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            chunks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  partTitle: { type: 'string' },
                  spokenText: { type: 'string' },
                  checkQuestion: { type: 'string' },
                  simpleFallback: { type: 'string' },
                },
                required: ['partTitle', 'spokenText', 'checkQuestion', 'simpleFallback'],
              },
            },
          },
          required: ['chunks'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{"chunks":[]}');
    res.json(parsed);
  } catch (err) {
    console.error('[tajweed/daily-tutor] error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

// 9. Quran Recitation Judging Panel (Tarteel / Tajweed / Both) with percentage scores
app.post('/api/memorize/judge', async (req: Request, res: Response) => {
  if (!requireApiKey(res)) return;
  try {
    const { passageTitle, expectedText, transcript, mode, userProfile } = req.body as {
      passageTitle?: string;
      expectedText?: string;
      transcript?: string;
      mode?: 'tarteel' | 'tajweed' | 'both';
      userProfile?: UserProfileInput;
    };

    if (!expectedText || !transcript) {
      res.status(400).json({ error: 'النص القرآني أو تفريغ التلاوة غير مكتمل.' });
      return;
    }

    const modeLabel = mode === 'tarteel'
      ? 'الترتيل وسلامة الألفاظ والوقف'
      : mode === 'tajweed'
      ? 'أحكام التجويد الأساسية (المد، الغنة، الإظهار، الإدغام، القلقلة)'
      : 'الترتيل والتجويد معًا';

    const prompt = `أنت عضو في لجنة تحكيم تعليمية للقرآن الكريم داخل التطبيق، تقيّم تلاوة المستخدم بلطف وصدق وإنصاف.
المقطع المختار: ${passageTitle || 'آيات قرآنية'}
النص القرآني الصحيح: ${expectedText}
تفريغ ما قرأه المستخدم عبر الميكروفون: ${transcript}
نوع الاختبار الذي اختاره المستخدم: ${modeLabel}

المطلوب: أعط تقييمًا رقميًا تقديريًا عادلًا من 0 إلى 100 بناءً على مطابقة التفريغ للنص الأصلي ومؤشرات التجويد والترتيل النصية:
- memorizationScore: نسبة دقة الحفظ ومطابقة الكلمات (0 إلى 100).
- tarteelScore: تقدير الترتيل واسترسال الآيات وسلامة الحروف (0 إلى 100).
- tajweedScore: تقدير تعليمي مبدئي لأحكام التجويد (مع ملاحظة أن التقييم مبني على تفريغ الصوت النصي وليس سماع الذبذبات الدقيقة من شيخ مجاز).
- finalScore: الدرجة النهائية الموزونة (0 إلى 100).
- strengths: قائمة من 2 إلى 3 نقاط إيجابية مشجعة.
- improvements: قائمة من 2 إلى 3 نصائح عملية محددة من الآيات لتحسين التلاوة.
- summaryNote: رسالة تشجيعية لطيفة قصيرة بدون أي رموز تنسيق مثل ** أو # أو *.
- honestyDisclaimer: تنويه أمانة واضح بأن التقييم تقديري تعليمي بالذكاء الاصطناعي ولا يغني عن التصحيح الشفهي عند شيخ متقن.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      system_instruction: `${SHEIKH_SYSTEM_INSTRUCTION}\nقيّم بلطف وتشجيع وموضوعية تامة دون مجاملة زائفة أو قسوة، وبدون أي رموز تنسيق.${buildUserProfileHint(userProfile)}`,
      generation_config: { thinking_level: 'minimal' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            memorizationScore: { type: 'integer' },
            tarteelScore: { type: 'integer' },
            tajweedScore: { type: 'integer' },
            finalScore: { type: 'integer' },
            strengths: { type: 'array', items: { type: 'string' } },
            improvements: { type: 'array', items: { type: 'string' } },
            summaryNote: { type: 'string' },
            honestyDisclaimer: { type: 'string' },
          },
          required: [
            'memorizationScore',
            'tarteelScore',
            'tajweedScore',
            'finalScore',
            'strengths',
            'improvements',
            'summaryNote',
            'honestyDisclaimer',
          ],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsed);
  } catch (err) {
    console.error('[memorize/judge] error:', err);
    const { status, message } = formatGeminiError(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (req: Request, res: Response) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'المسار غير موجود.' });
          return;
        }
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Al-Deen Al-Islami server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
