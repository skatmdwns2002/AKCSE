// API utility for calling Gemini AI

class GeminiAPI {
  constructor() {
    this.apiKey = null;
    this.cache = new Map();
    this.initializeApiKey();
  }

  async initializeApiKey() {
    const data = await chrome.storage.sync.get(['apiKey']);
    this.apiKey = data.apiKey;
  }

  async ensureApiKey() {
    if (!this.apiKey) {
      await this.initializeApiKey();
    }
    if (!this.apiKey) {
      throw new Error('API key not configured. Please set it in the extension popup.');
    }
  }

  async callGemini(prompt, type = 'general') {
    await this.ensureApiKey();

    // Check cache
    const cacheKey = `${type}:${prompt}`;
    if (this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey);
    }

    try {
      const response = await chrome.runtime.sendMessage({
        action: 'callGemini',
        data: {
          apiKey: this.apiKey,
          prompt,
          type
        }
      });

      if (!response.success) {
        throw new Error(response.error);
      }

      // Cache the result
      this.cache.set(cacheKey, response.data);
      
      // Limit cache size
      if (this.cache.size > 100) {
      }
    }
    catch {
    }
  }
}