import crypto from 'node:crypto';
import { GoogleGenerativeAI } from '@google/generative-ai';

const DEFAULT_MODEL = 'gemini-2.5-flash';
const DEFAULT_TIMEOUT_MS = 25000;
const CACHE_TTL_MS = 60 * 1000;
const MAX_CACHE_ENTRIES = 100;

const responseCache = new Map();
const inFlightRequests = new Map();

function pruneCache() {
  const now = Date.now();
  for (const [key, entry] of responseCache) {
    if (entry.expiresAt <= now) responseCache.delete(key);
  }
  while (responseCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = responseCache.keys().next().value;
    responseCache.delete(oldestKey);
  }
}

function classifyGeminiError(error) {
  if (error?.status && [422, 429, 502, 503, 504].includes(error.status)) return error;
  const message = String(error?.message || '');
  if (error?.name === 'AbortError' || /timed out|timeout/i.test(message)) {
    return Object.assign(new Error('AI generation timed out. Please try again.'), { status: 504 });
  }
  if (error?.status === 429 || /429|resource_exhausted|rate limit|quota/i.test(message)) {
    return Object.assign(new Error('AI service is temporarily busy or rate-limited. Please wait a moment and try again.'), { status: 429 });
  }
  if (/api_key_invalid|api key not valid|permission_denied|unauthorized|401|403/i.test(message)) {
    return Object.assign(new Error('Gemini API authentication failed. Check GEMINI_API_KEY configuration.'), { status: 502 });
  }
  if (/safety|blocked/i.test(message)) {
    return Object.assign(new Error('The AI could not generate a response for this input. Try editing the text and retrying.'), { status: 422 });
  }
  return Object.assign(new Error('AI generation failed. Check your Gemini API key, model access and network connection.'), { status: 502 });
}

export function parseGeminiJson(output) {
  const text = String(output || '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) {
    throw Object.assign(new Error('Gemini did not return valid JSON.'), { status: 502 });
  }
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    throw Object.assign(new Error('Gemini returned malformed JSON. Please try again.'), { status: 502 });
  }
}

export async function generateWithGemini({
  prompt,
  json = false,
  timeoutMs = Number(process.env.GEMINI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS,
  cacheScope = '',
  bypassCache = false,
  missingKeyMessage = 'Gemini is not configured yet. Add GEMINI_API_KEY to backend/.env.'
}) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(new Error(missingKeyMessage), { status: 503 });
  }

  const modelName = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const cacheEnabled = process.env.NODE_ENV !== 'test' && !bypassCache && Boolean(cacheScope);
  const cacheKey = cacheEnabled
    ? crypto.createHash('sha256').update(`${cacheScope}:${modelName}:${json ? '1' : '0'}:${prompt}`).digest('hex')
    : null;

  if (cacheKey) {
    pruneCache();
    const cached = responseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }
    if (inFlightRequests.has(cacheKey)) {
      return inFlightRequests.get(cacheKey);
    }
  }

  const execute = async () => {
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({
      model: modelName,
      ...(json ? { generationConfig: { responseMimeType: 'application/json' } } : {})
    });

    const controller = new AbortController();
    let timer;
    try {
      const timeoutPromise = new Promise((_, reject) => {
        timer = setTimeout(() => {
          controller.abort();
          reject(Object.assign(new Error('AI generation timed out. Please try again.'), { status: 504 }));
        }, timeoutMs);
      });

      const result = await Promise.race([
        model.generateContent(prompt, { signal: controller.signal, timeout: timeoutMs }),
        timeoutPromise
      ]);

      const candidate = result?.response?.candidates?.[0];
      if (candidate?.finishReason && ['SAFETY', 'RECITATION', 'PROHIBITED_CONTENT'].includes(candidate.finishReason)) {
        throw Object.assign(new Error('The AI response was blocked by safety filters. Please edit your input and try again.'), { status: 422 });
      }

      const text = typeof result?.response?.text === 'function' ? result.response.text().trim() : '';
      if (!text) {
        throw Object.assign(new Error('Gemini returned an empty suggestion. Please try again.'), { status: 502 });
      }
      if (cacheKey) {
        responseCache.set(cacheKey, { value: text, expiresAt: Date.now() + CACHE_TTL_MS });
      }
      return text;
    } catch (error) {
      throw classifyGeminiError(error);
    } finally {
      clearTimeout(timer);
    }
  };

  const promise = execute().finally(() => {
    if (cacheKey) inFlightRequests.delete(cacheKey);
  });
  if (cacheKey) inFlightRequests.set(cacheKey, promise);
  return promise;
}
