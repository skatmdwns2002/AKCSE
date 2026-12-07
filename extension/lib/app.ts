// The on-page Visable app: wires settings, question detection, AI help,
// translation and autofill together. Reacts live to popup toggles.
import { findLanguage } from '../../shared/languages';
import { fillPage, findCandidates, isEmpty } from './autofill';
import { contextFor, findQuestions, INJECTED_ATTR, type Question } from './fields';
import { sendAi, type AiResponse } from './messages';
import {
  getPreferences,
  getProfile,
  hasProfile,
  KEYS,
  type Preferences,
  type Profile,
} from './settings';
import { createHelpButton, Overlay, type PopoverAction } from './ui';

function debounce<T extends unknown[]>(fn: (...a: T) => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined;
  const wrapped = (...a: T) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
  wrapped.cancel = () => clearTimeout(t);
  return wrapped;
}

export class VisableApp {
  private prefs!: Preferences;
  private profile: Profile = {};
  private overlay: Overlay | null = null;
  private questions = new WeakMap<Element, Question>();
  private observer: MutationObserver | null = null;
  private requestSeq = 0;

  private scheduleScan = debounce(() => this.apply(), 400);

  constructor(
    private readonly doc: Document = document,
    private readonly ai: typeof sendAi = sendAi,
  ) {}

  async start(): Promise<void> {
    [this.prefs, this.profile] = await Promise.all([getPreferences(), getProfile()]);
    chrome.storage.onChanged.addListener(this.onStorage);
    this.doc.addEventListener('click', this.onHelpActivate, true);
    this.doc.addEventListener('keydown', this.onHelpKey, true);
    this.doc.addEventListener('mouseup', this.onMouseUp);
    this.doc.addEventListener('selectionchange', this.onSelectionChange);
    this.doc.addEventListener('input', this.onUserInput, true);
    this.observer = new MutationObserver(() => this.scheduleScan());
    this.observer.observe(this.doc.body, { childList: true, subtree: true });
    this.apply();
  }

  stop(): void {
    chrome.storage.onChanged.removeListener(this.onStorage);
    this.doc.removeEventListener('click', this.onHelpActivate, true);
    this.doc.removeEventListener('keydown', this.onHelpKey, true);
    this.doc.removeEventListener('mouseup', this.onMouseUp);
    this.doc.removeEventListener('selectionchange', this.onSelectionChange);
    this.doc.removeEventListener('input', this.onUserInput, true);
    this.observer?.disconnect();
    this.scheduleScan.cancel();
    this.teardown();
  }

  // ---------------------------------------------------------------------------

  private onStorage = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'sync' && changes[KEYS.prefs]) {
      void getPreferences().then((p) => {
        this.prefs = p;
        this.overlay?.hidePopover();
        this.apply();
      });
    }
    if (area === 'local' && changes[KEYS.profile]) {
      void getProfile().then((p) => {
        this.profile = p;
        this.apply();
      });
    }
  };

  private ensureOverlay(): Overlay {
    if (!this.overlay) this.overlay = new Overlay(this.doc);
    return this.overlay;
  }

  /** Bring the page in line with current settings. Safe to call repeatedly. */
  apply(): void {
    if (!this.prefs.enabled) {
      this.teardown();
      return;
    }
    const overlay = this.ensureOverlay();
    if (this.prefs.help) this.addHelpButtons();
    else this.removeHelpButtons();
    if (!this.prefs.translate) overlay.hideSelectionButton();
    this.updatePill();
  }

  private teardown(): void {
    this.removeHelpButtons();
    this.overlay?.destroy();
    this.overlay = null;
  }

  // ---- 💡 field help ---------------------------------------------------------

  private addHelpButtons(): void {
    for (const q of findQuestions(this.doc)) {
      if (q.element.querySelector(`:scope > [${INJECTED_ATTR}="help"]`)) continue;
      const btn = createHelpButton(this.doc, q.text);
      this.questions.set(btn, q);
      q.element.append(btn);
    }
  }

  private removeHelpButtons(): void {
    this.doc.querySelectorAll(`[${INJECTED_ATTR}="help"]`).forEach((b) => b.remove());
  }

  private helpButtonFrom(target: EventTarget | null): HTMLElement | null {
    return target instanceof Element ? target.closest<HTMLElement>(`[${INJECTED_ATTR}="help"]`) : null;
  }

  private onHelpActivate = (e: MouseEvent) => {
    const btn = this.helpButtonFrom(e.target);
    if (!btn) return;
    // Stop the <label> from toggling/focusing its control.
    e.preventDefault();
    e.stopPropagation();
    this.toggleExplain(btn);
  };

  private onHelpKey = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const btn = this.helpButtonFrom(e.target);
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    this.toggleExplain(btn);
  };

  private toggleExplain(btn: HTMLElement): void {
    const overlay = this.ensureOverlay();
    if (overlay.isPopoverFor(btn)) {
      overlay.hidePopover();
      return;
    }
    const q = this.questions.get(btn);
    if (!q) return;
    void this.explain(btn, q);
  }

  private async explain(btn: HTMLElement, q: Question): Promise<void> {
    const overlay = this.ensureOverlay();
    const seq = ++this.requestSeq;
    const title = 'What this question means';
    overlay.showPopover(btn, { title, quote: q.text, state: 'loading' });
    const res = await this.ai({ type: 'explain', question: q.text, context: contextFor(q) });
    if (seq !== this.requestSeq || !overlay.isPopoverFor(btn)) return;

    const actions: PopoverAction[] = [];
    if (res.ok && this.prefs.translate && this.prefs.language !== 'en') {
      const lang = findLanguage(this.prefs.language);
      actions.push({
        label: `Show question in ${lang?.native ?? 'my language'}`,
        run: () => void this.translateInto(btn, q.text),
      });
    }
    if (!res.ok && res.code !== 'no-key') actions.push({ label: 'Try again', run: () => void this.explain(btn, q) });
    overlay.updatePopover(this.toContent(title, q.text, res, actions));
  }

  // ---- 🌐 translation --------------------------------------------------------

  private async translateInto(anchor: Element, text: string): Promise<void> {
    const overlay = this.ensureOverlay();
    const seq = ++this.requestSeq;
    const lang = findLanguage(this.prefs.language);
    const title = `Translation · ${lang?.native ?? 'English'}`;
    overlay.showPopover(anchor, { title, quote: text, state: 'loading' });
    const res = await this.ai({ type: 'translate', text });
    if (seq !== this.requestSeq || !overlay.isPopoverFor(anchor)) return;
    const actions: PopoverAction[] = res.ok || res.code === 'no-key'
      ? []
      : [{ label: 'Try again', run: () => void this.translateInto(anchor, text) }];
    overlay.updatePopover(this.toContent(title, text, res, actions));
  }

  private onMouseUp = (e: MouseEvent) => {
    if (!this.prefs.enabled || !this.prefs.translate || !this.overlay) return;
    if (e.composedPath().some((n) => n instanceof Element && n.hasAttribute(INJECTED_ATTR))) return;
    // Let the selection settle first.
    setTimeout(() => {
      const sel = this.doc.getSelection();
      const text = sel?.toString().trim() ?? '';
      if (!sel || sel.rangeCount === 0 || text.length < 2 || text.length > 2000) return;
      // Don't offer translation for text typed inside form fields.
      const node = sel.anchorNode;
      const el = node instanceof Element ? node : node?.parentElement;
      if (!el || el.closest('input, textarea, [contenteditable="true"]')) return;
      const rect = sel.getRangeAt(0).getBoundingClientRect();
      this.overlay?.showSelectionButton(rect, this.prefs.language, () => void this.translateInto(el, text));
    }, 10);
  };

  private onSelectionChange = () => {
    if (!this.overlay) return;
    const text = this.doc.getSelection()?.toString().trim() ?? '';
    if (!text) this.overlay.hideSelectionButton();
  };

  // ---- ⚡ autofill -----------------------------------------------------------

  private fillableCount(): number {
    return findCandidates(this.doc).filter((c) => this.profile[c.key] && isEmpty(c.control)).length;
  }

  private updatePill(): void {
    const overlay = this.overlay;
    if (!overlay) return;
    if (!this.prefs.autofill || !hasProfile(this.profile)) {
      overlay.hideFillPill();
      return;
    }
    const count = this.fillableCount();
    if (count === 0) overlay.hideFillPill();
    else overlay.showFillPill(count, () => this.fill());
  }

  private onUserInput = debounce((e: Event) => {
    if (e.target instanceof Element && e.target.hasAttribute(INJECTED_ATTR)) return;
    this.updatePill();
  }, 300);

  private fill(): void {
    const overlay = this.ensureOverlay();
    const report = fillPage(this.profile, this.doc);
    for (const { control } of report.filled) {
      control.classList.add('visable-filled');
      setTimeout(() => control.classList.remove('visable-filled'), 2500);
    }
    const n = report.filled.length;
    let msg = n
      ? `Filled ${n} field${n === 1 ? '' : 's'}. Please check every answer before you submit.`
      : 'Nothing to fill on this page.';
    if (report.failed.length) {
      msg += ` ${report.failed.length} field${report.failed.length === 1 ? '' : 's'} need${report.failed.length === 1 ? 's' : ''} your attention.`;
    }
    overlay.toast(msg, 5000);
    this.updatePill();
  }

  // ---------------------------------------------------------------------------

  private toContent(title: string, quote: string, res: AiResponse, actions: PopoverAction[]) {
    return res.ok
      ? { title, quote, state: 'text' as const, text: res.text, lang: this.prefs.language, actions }
      : { title, quote, state: 'error' as const, text: res.error, actions };
  }
}
