// Visable proxy — a Cloudflare Worker that holds the Gemini API key so
// students don't need their own. It only exposes two fixed operations
// (explain, translate) and builds prompts itself, so it can't be used as
// a free general-purpose Gemini relay.
import { findLanguage } from '../../shared/languages';
import { buildExplainPrompt, buildTranslatePrompt, LIMITS } from '../../shared/prompts';
import { DEFAULT_MODEL, GeminiError, generate } from '../../shared/gemini';

export interface Env {
  GEMINI_API_KEY: string;
  GEMINI_MODEL?: string;
  /** Comma-separated Chrome extension IDs allowed to call the proxy. Empty = any extension (dev only). */
  ALLOWED_EXTENSION_IDS?: string;
  /** Cloudflare Workers rate limiting binding (see wrangler.toml). */
  RATE_LIMITER?: { limit(opts: { key: string }): Promise<{ success: boolean }> };
}

export interface Deps {
  generate: typeof generate;
  /** Response cache; defaults to the Workers Cache API when available. */
  cache?: Cache | null;
}

const CACHE_TTL_SECONDS = 7 * 24 * 3600;

function allowedOrigin(origin: string | null, env: Env): string | null {
  if (!origin) return null;
  const m = /^chrome-extension:\/\/([a-p]{32})$/.exec(origin);
  if (!m) return null;
  const ids = (env.ALLOWED_EXTENSION_IDS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return ids.length === 0 || ids.includes(m[1]!) ? origin : null;
}

function json(body: unknown, status: number, origin: string | null, extra: HeadersInit = {}): Response {
  const headers = new Headers({ 'Content-Type': 'application/json; charset=utf-8', ...extra });
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Vary', 'Origin');
  }
  return new Response(JSON.stringify(body), { status, headers });
}

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

type Parsed =
  | { ok: true; prompt: string; cacheKey: string }
  | { ok: false; error: string };

function str(v: unknown): string | undefined {
  return typeof v === 'string' ? v.trim() : undefined;
}

export function parseBody(op: 'explain' | 'translate', body: unknown): Parsed {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Expected a JSON object' };
  const b = body as Record<string, unknown>;
  const language = str(b.language) ?? 'en';
  if (!findLanguage(language)) return { ok: false, error: 'Unsupported language' };

  if (op === 'explain') {
    const question = str(b.question);
    const context = str(b.context) ?? '';
    if (!question || question.length < 2 || question.length > LIMITS.question) {
      return { ok: false, error: `question must be 2-${LIMITS.question} characters` };
    }
    if (context.length > LIMITS.context) return { ok: false, error: 'context too long' };
    return {
      ok: true,
      prompt: buildExplainPrompt({ question, context, language }),
      cacheKey: `explain|${language}|${question.toLowerCase()}|${context.toLowerCase()}`,
    };
  }

  const text = str(b.text);
  if (!text || text.length > LIMITS.translate) {
    return { ok: false, error: `text must be 1-${LIMITS.translate} characters` };
  }
  return {
    ok: true,
    prompt: buildTranslatePrompt({ text, language }),
    cacheKey: `translate|${language}|${text.toLowerCase()}`,
  };
}

export async function handle(request: Request, env: Env, deps: Deps): Promise<Response> {
  const url = new URL(request.url);
  const origin = allowedOrigin(request.headers.get('Origin'), env);

  if (request.method === 'OPTIONS') {
    if (!origin) return new Response(null, { status: 403 });
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      },
    });
  }

  if (url.pathname === '/health') return json({ ok: true }, 200, origin);

  const op = url.pathname === '/v1/explain' ? 'explain' : url.pathname === '/v1/translate' ? 'translate' : null;
  if (!op) return json({ error: 'Not found' }, 404, origin);
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, origin, { Allow: 'POST' });
  if (!origin) return json({ error: 'Origin not allowed' }, 403, null);
  if (!env.GEMINI_API_KEY) return json({ error: 'Proxy is not configured' }, 500, origin);

  const length = Number(request.headers.get('Content-Length') ?? '0');
  if (length > 16_384) return json({ error: 'Request too large' }, 413, origin);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON' }, 400, origin);
  }
  const parsed = parseBody(op, body);
  if (!parsed.ok) return json({ error: parsed.error }, 400, origin);

  // Cached answers are free and don't count against the rate limit.
  const cache = deps.cache ?? null;
  const cacheUrl = `https://visable-cache.internal/${await sha256(parsed.cacheKey)}`;
  if (cache) {
    const hit = await cache.match(cacheUrl);
    if (hit) {
      const data = (await hit.json()) as { text: string };
      return json({ text: data.text, cached: true }, 200, origin);
    }
  }

  if (env.RATE_LIMITER) {
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const { success } = await env.RATE_LIMITER.limit({ key: ip });
    if (!success) return json({ error: 'Too many requests. Please wait a minute.' }, 429, origin, { 'Retry-After': '60' });
  }

  try {
    const text = await deps.generate({
      apiKey: env.GEMINI_API_KEY,
      model: env.GEMINI_MODEL || DEFAULT_MODEL,
      prompt: parsed.prompt,
    });
    if (cache) {
      await cache.put(
        cacheUrl,
        new Response(JSON.stringify({ text }), {
          headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${CACHE_TTL_SECONDS}` },
        }),
      );
    }
    return json({ text }, 200, origin);
  } catch (err) {
    if (err instanceof GeminiError && err.status === 429) {
      return json({ error: 'Visable is busy right now. Please try again shortly.' }, 429, origin, { 'Retry-After': '30' });
    }
    console.error('generate failed', err);
    return json({ error: 'The AI service had a problem. Please try again.' }, 502, origin);
  }
}

export default {
  fetch(request: Request, env: Env): Promise<Response> {
    const cache = typeof caches !== 'undefined' ? (caches as unknown as { default: Cache }).default : null;
    return handle(request, env, { generate, cache });
  },
};
