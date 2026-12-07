import { createAiClient } from '../lib/ai';
import { AnswerCache } from '../lib/cache';
import type { AiRequest } from '../lib/messages';
import { getAiSettings, getPreferences } from '../lib/settings';

declare const __PROXY_URL__: string;

export default defineBackground(() => {
  const cache = new AnswerCache(chrome.storage.session ?? null);
  const ai = createAiClient({
    proxyUrl: __PROXY_URL__,
    getAi: getAiSettings,
    getLanguage: async () => (await getPreferences()).language,
    cache,
  });

  chrome.runtime.onMessage.addListener((message: AiRequest, sender, sendResponse) => {
    // Only accept messages from this extension's own pages and content scripts.
    if (sender.id !== chrome.runtime.id) return false;
    if (!message || typeof message !== 'object' || !('type' in message)) return false;
    ai.handle(message).then(sendResponse);
    return true; // async response
  });
});
