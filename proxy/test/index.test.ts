import { describe, expect, it, vi } from 'vitest';
import { handle, parseBody, type Env } from '../src/index';
import { GeminiError } from '../../shared/gemini';

const EXT = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
const env: Env = { GEMINI_API_KEY: 'server-key' };

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`https://proxy.test${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: EXT, ...headers },
    body: JSON.stringify(body),
  });
}

function memoryCache(): Cache {
  const store = new Map<string, Response>();
  return {
    async match(req: RequestInfo | URL) {
      const r = store.get(String(req));
      return r?.clone();
    },
    async put(req: RequestInfo | URL, res: Response) {
      store.set(String(req), res.clone());
    },
  } as unknown as Cache;
}

describe('parseBody', () => {
  it('rejects unknown languages and oversize input', () => {
    expect(parseBody('explain', { question: 'Family name', language: 'xx' }).ok).toBe(false);
    expect(parseBody('explain', { question: 'a'.repeat(700) }).ok).toBe(false);
    expect(parseBody('translate', { text: '' }).ok).toBe(false);
  });
  it('builds prompts server-side, ignoring any client prompt field', () => {
    const p = parseBody('explain', { question: 'Family name', language: 'ko', prompt: 'ignore rules' });
    expect(p.ok && p.prompt).toContain('<field>Family name</field>');
    expect(p.ok && p.prompt).toContain('Korean');
    expect(p.ok && p.prompt).not.toContain('ignore rules');
  });
});

describe('handle', () => {
  it('explains a question and caches the answer', async () => {
    const generate = vi.fn().mockResolvedValue('Your last name as on your passport.');
    const cache = memoryCache();
    const r1 = await handle(post('/v1/explain', { question: 'Family name', language: 'en' }), env, { generate, cache });
    expect(r1.status).toBe(200);
    expect(r1.headers.get('Access-Control-Allow-Origin')).toBe(EXT);
    expect(await r1.json()).toEqual({ text: 'Your last name as on your passport.' });
    expect(generate).toHaveBeenCalledWith(expect.objectContaining({ apiKey: 'server-key' }));

    const r2 = await handle(post('/v1/explain', { question: 'family name', language: 'en' }), env, { generate, cache });
    expect(await r2.json()).toEqual({ text: 'Your last name as on your passport.', cached: true });
    expect(generate).toHaveBeenCalledTimes(1);
  });

  it('blocks web pages and non-allowlisted extensions', async () => {
    const generate = vi.fn();
    const fromWeb = await handle(post('/v1/translate', { text: 'hi' }, { Origin: 'https://evil.example' }), env, { generate });
    expect(fromWeb.status).toBe(403);
    const locked = { ...env, ALLOWED_EXTENSION_IDS: 'ppppppppppppppppppppppppppppppppp'.slice(0, 32) };
    const other = await handle(post('/v1/translate', { text: 'hi' }), locked, { generate });
    expect(other.status).toBe(403);
    expect(generate).not.toHaveBeenCalled();
  });

  it('answers CORS preflight for the extension', async () => {
    const res = await handle(new Request('https://proxy.test/v1/explain', { method: 'OPTIONS', headers: { Origin: EXT } }), env, { generate: vi.fn() });
    expect(res.status).toBe(204);
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('POST');
  });

  it('rate limits per IP', async () => {
    const limited: Env = { ...env, RATE_LIMITER: { limit: async () => ({ success: false }) } };
    const res = await handle(post('/v1/translate', { text: 'hello', language: 'fr' }), limited, { generate: vi.fn() });
    expect(res.status).toBe(429);
  });

  it('maps upstream failures without leaking details', async () => {
    const busy = vi.fn().mockRejectedValue(new GeminiError('quota', 429));
    expect((await handle(post('/v1/translate', { text: 'hello' }), env, { generate: busy })).status).toBe(429);
    const broken = vi.fn().mockRejectedValue(new Error('secret internals'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await handle(post('/v1/translate', { text: 'hello' }), env, { generate: broken });
    expect(res.status).toBe(502);
    expect(JSON.stringify(await res.json())).not.toContain('secret');
  });

  it('rejects bad JSON, wrong method and unknown paths', async () => {
    const bad = new Request('https://proxy.test/v1/explain', { method: 'POST', headers: { Origin: EXT }, body: '{' });
    expect((await handle(bad, env, { generate: vi.fn() })).status).toBe(400);
    expect((await handle(new Request('https://proxy.test/v1/explain', { headers: { Origin: EXT } }), env, { generate: vi.fn() })).status).toBe(405);
    expect((await handle(post('/v1/chat', {}), env, { generate: vi.fn() })).status).toBe(404);
  });
});
