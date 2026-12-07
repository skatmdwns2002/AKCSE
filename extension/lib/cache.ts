// Small LRU cache for AI answers. Backed by chrome.storage.session when
// available so answers survive the MV3 service worker being suspended,
// but are dropped when the browser closes.

export interface SessionStore {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
}

const STORE_KEY = 'visable:cache';

export class AnswerCache {
  private map = new Map<string, string>();
  private loaded = false;

  constructor(
    private readonly store: SessionStore | null,
    private readonly maxEntries = 300,
  ) {}

  static key(...parts: string[]): string {
    return parts.map((p) => p.trim().toLowerCase().replace(/\s+/g, ' ')).join('␟');
  }

  private async load(): Promise<void> {
    if (this.loaded || !this.store) {
      this.loaded = true;
      return;
    }
    this.loaded = true;
    try {
      const got = await this.store.get(STORE_KEY);
      const entries = got[STORE_KEY] as [string, string][] | undefined;
      if (Array.isArray(entries)) {
        for (const [k, v] of entries) if (!this.map.has(k)) this.map.set(k, v);
      }
    } catch {
      // session storage unavailable: memory-only is fine
    }
  }

  async get(key: string): Promise<string | undefined> {
    await this.load();
    const value = this.map.get(key);
    if (value !== undefined) {
      // refresh recency
      this.map.delete(key);
      this.map.set(key, value);
    }
    return value;
  }

  async set(key: string, value: string): Promise<void> {
    await this.load();
    this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
    if (this.store) {
      try {
        await this.store.set({ [STORE_KEY]: [...this.map.entries()] });
      } catch {
        // ignore quota errors; memory cache still works
      }
    }
  }

  get size(): number {
    return this.map.size;
  }
}
