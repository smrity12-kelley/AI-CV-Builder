import crypto from 'node:crypto';

const DEFAULT_MODEL = 'gpt-5.4-mini';
const API_URL = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_TIMEOUT_MS = 30000;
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
    responseCache.delete(responseCache.keys().next().value);
  }
}

function aiError(message, status) {
  return Object.assign(new Error(message), { status });
}

function classifyOpenAIError(error) {
  if (error?.status && [422, 429, 502, 503, 504].includes(error.status) && !error.fromApi) return error;
  const message = String(error?.message || '');
  if (error?.name === 'AbortError' || /timed out|timeout/i.test(message)) {
    return aiError('AI generation timed out. Please try again.', 504);
  }
  if (error?.status === 429 || /rate limit|quota/i.test(message)) {
    return aiError('AI service is temporarily busy or rate-limited. Please wait a moment and try again.', 429);
  }
  if (error?.status === 401 || error?.status === 403) {
    return aiError('OpenAI API authentication failed. Check OPENAI_API_KEY configuration.', 502);
  }
  if (/content_policy|safety|flagged/i.test(message)) {
    return aiError('The AI could not generate a response for this input. Try editing the text and retrying.', 422);
  }
  return aiError('AI generation failed. Check your OpenAI API key, model access and network connection.', 502);
}

export function parseAIJson(output) {
  const text = String(output || '').trim();
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end < start) throw aiError('The AI did not return valid JSON.', 502);
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    throw aiError('The AI returned malformed JSON. Please try again.', 502);
  }
}

const JSON_SYSTEM = 'You are a careful career-tools assistant. Respond with a single valid JSON object only, no prose and no markdown.';

export async function generateAIText({
  prompt,
  system,
  json = false,
  timeoutMs = Number(process.env.OPENAI_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS,
  cacheScope = '',
  bypassCache = false,
  missingKeyMessage = 'AI is not configured yet. Add OPENAI_API_KEY to backend/.env.'
}) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw aiError(missingKeyMessage, 503);

  const model = process.env.OPENAI_MODEL || DEFAULT_MODEL;
  const systemMessage = [system, json ? JSON_SYSTEM : ''].filter(Boolean).join('\n\n') || undefined;
  const cacheEnabled = process.env.NODE_ENV !== 'test' && !bypassCache && Boolean(cacheScope);
  const cacheKey = cacheEnabled
    ? crypto.createHash('sha256').update(`${cacheScope}:${model}:${json ? '1' : '0'}:${systemMessage || ''}:${prompt}`).digest('hex')
    : null;

  if (cacheKey) {
    pruneCache();
    const cached = responseCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    if (inFlightRequests.has(cacheKey)) return inFlightRequests.get(cacheKey);
  }

  const execute = async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const messages = [
        ...(systemMessage ? [{ role: 'system', content: systemMessage }] : []),
        { role: 'user', content: prompt }
      ];
      const response = await fetch(API_URL, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages,
          ...(json ? { response_format: { type: 'json_object' } } : {})
        })
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw Object.assign(new Error(body?.error?.message || `OpenAI request failed (${response.status})`), {
          status: response.status,
          fromApi: true
        });
      }
      const choice = body?.choices?.[0];
      if (choice?.finish_reason === 'content_filter') {
        throw aiError('The AI response was blocked by safety filters. Please edit your input and try again.', 422);
      }
      const text = String(choice?.message?.content || '').trim();
      if (!text) throw aiError('The AI returned an empty suggestion. Please try again.', 502);
      if (cacheKey) responseCache.set(cacheKey, { value: text, expiresAt: Date.now() + CACHE_TTL_MS });
      return text;
    } catch (error) {
      throw classifyOpenAIError(error);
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
