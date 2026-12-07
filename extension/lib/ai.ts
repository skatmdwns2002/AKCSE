// AI client used by the background worker.
// - Personal key saved            -> call Gemini directly with the user's key.
// - No key, proxy built in        -> Visable proxy (its server holds the key).
// - No key, no proxy (default)    -> nothing is sent; ask the user for a key.
import { buildExplainPrompt, buildTranslatePrompt, LIMITS } from '../../shared/prompts';
import { DEFAULT_MODEL, GeminiError, generate } from '../../shared/gemini';
import { AnswerCache } from './cache';
import type { AiRequest, AiResponse, ErrorCode } from './messages';
import type { AiSettings } from './settings';

export interface AiDeps {
  /** Empty string = no shared proxy (the default build). */
  proxyUrl: string;
  getAi: () => Promise<AiSettings>;
  getLanguage: () => Promise<string>;
  cache: AnswerCache;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

class AiError extends Error {
  constructor(
    message: string,
    readonly code: ErrorCode,
  ) {
    super(message);
  }
}

function codeForStatus(status: number): ErrorCode {
  if (status === 400 || status === 413 || status === 422) return 'bad-input';
  if (status === 401 || status === 403) return 'auth';
  if (status === 429) return 'rate-limited';
  return 'server';
}

export function createAiClient(deps: AiDeps) {
  const fetchImpl = deps.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const timeoutMs = deps.timeoutMs ?? 20_000;
  const hasProxy = deps.proxyUrl.trim() !== '';
  const NO_KEY: AiResponse = {
    ok: false,
    code: 'no-key',
    error: 'Add your Gemini API key in Visable → Settings to use explanations and translation.',
  };

  async function viaProxy(path: 'explain' | 'translate', body: object): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(`${deps.proxyUrl.replace(/\/$/, '')}/v1/${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        const code = res.ok ? 'server' : codeForStatus(res.status);
        const message =
          code === 'rate-limited'
            ? 'Visable is busy right now. Try again in a minute, or add your own Gemini key in Settings.'
            : (data.error ?? `Visable service error (${res.status})`);
        throw new AiError(message, code);
      }
      return data.text;
    } catch (err) {
      if (err instanceof AiError) throw err;
      throw new AiError('Could not reach the Visable service. Check your connection.', 'network');
    } finally {
      clearTimeout(timer);
    }
  }

  async function viaOwnKey(settings: AiSettings, prompt: string): Promise<string> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await generate({
        apiKey: settings.apiKey,
        model: settings.model || DEFAULT_MODEL,
        prompt,
        fetchImpl,
        signal: controller.signal,
      });
    } catch (err) {
      if (err instanceof GeminiError) {
        const code = codeForStatus(err.status);
        const message =
          code === 'auth'
            ? 'Your Gemini API key was rejected. Check it in Settings, or remove it to use the Visable service.'
            : err.message;
        throw new AiError(message, code);
      }
      throw new AiError('Could not reach Gemini. Check your connection.', 'network');
    } finally {
      clearTimeout(timer);
    }
  }

  async function run(
    kind: 'explain' | 'translate',
    payload: Record<string, string | undefined>,
    prompt: string,
    cacheKey: string,
  ): Promise<AiResponse> {
    const settings = await deps.getAi();
    if (!settings.apiKey && !hasProxy) return NO_KEY;
    const via = settings.apiKey ? 'own-key' : 'proxy';
    const cached = await deps.cache.get(cacheKey);
    if (cached) return { ok: true, text: cached, cached: true, via };
    try {
      const text =
        via === 'own-key' ? await viaOwnKey(settings, prompt) : await viaProxy(kind, payload);
      await deps.cache.set(cacheKey, text);
      return { ok: true, text, via };
    } catch (err) {
      const e = err instanceof AiError ? err : new AiError(String(err), 'server');
      return { ok: false, error: e.message, code: e.code };
    }
  }

  return {
    async handle(request: AiRequest): Promise<AiResponse> {
      const language = await deps.getLanguage();

      if (request.type === 'explain') {
        const question = request.question?.trim() ?? '';
        if (question.length < 2 || question.length > LIMITS.question) {
          return { ok: false, code: 'bad-input', error: 'This question is too short or too long to explain.' };
        }
        const context = request.context?.slice(0, LIMITS.context);
        return run(
          'explain',
          { question, context, language },
          buildExplainPrompt({ question, context, language }),
          AnswerCache.key('explain', language, question, context ?? ''),
        );
      }

      if (request.type === 'translate') {
        const text = request.text?.trim() ?? '';
        if (text.length < 1 || text.length > LIMITS.translate) {
          return { ok: false, code: 'bad-input', error: `Select between 1 and ${LIMITS.translate} characters to translate.` };
        }
        return run(
          'translate',
          { text, language },
          buildTranslatePrompt({ text, language }),
          AnswerCache.key('translate', language, text),
        );
      }

      if (request.type === 'testConnection') {
        const settings = await deps.getAi();
        if (!settings.apiKey && !hasProxy) return NO_KEY;
        const via = settings.apiKey ? 'own-key' : 'proxy';
        try {
          const prompt = buildTranslatePrompt({ text: 'Study permit', language });
          const text =
            via === 'own-key'
              ? await viaOwnKey(settings, prompt)
              : await viaProxy('translate', { text: 'Study permit', language });
          return { ok: true, text, via };
        } catch (err) {
          const e = err instanceof AiError ? err : new AiError(String(err), 'server');
          return { ok: false, error: e.message, code: e.code };
        }
      }

      return { ok: false, code: 'bad-input', error: 'Unknown request' };
    },
  };
}
