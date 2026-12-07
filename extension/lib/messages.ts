// Message protocol between content script / popup and the background worker.
// All AI calls happen in the background worker, never in the page.

export type AiRequest =
  | { type: 'explain'; question: string; context?: string }
  | { type: 'translate'; text: string }
  | { type: 'testConnection' };

export type ErrorCode = 'no-key' | 'bad-input' | 'rate-limited' | 'auth' | 'network' | 'server';

export type AiResponse =
  | { ok: true; text: string; cached?: boolean; via: 'proxy' | 'own-key' }
  | { ok: false; error: string; code: ErrorCode };

export function sendAi(request: AiRequest): Promise<AiResponse> {
  return chrome.runtime.sendMessage(request).catch(
    (err: unknown): AiResponse => ({
      ok: false,
      code: 'network',
      error: err instanceof Error ? err.message : 'Could not reach the Visable background service',
    }),
  );
}
