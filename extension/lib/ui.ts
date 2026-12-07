// On-page UI. Floating pieces (popover, autofill pill, selection button,
// toast) live in a shadow root so IRCC's CSS can't break them and
// ours can't break IRCC's. Only the small 💡 buttons sit in the page DOM.
import { findLanguage, isRtl } from '../../shared/languages';
import { INJECTED_ATTR } from './fields';

const BRAND = { blue: '#003366', mint: '#00FFCC', ink: '#0b1b2b' };

const SHADOW_CSS = `
:host { all: initial; font-family: system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif; }
* { box-sizing: border-box; font-family: inherit; }
.pop {
  position: fixed; z-index: 2147483646; width: min(380px, calc(100vw - 24px));
  background: #fff; color: ${BRAND.ink}; border-radius: 12px; border: 1px solid #d5dde6;
  box-shadow: 0 12px 32px rgba(0, 32, 64, .22); font-size: 14px; line-height: 1.5; overflow: hidden;
}
.pop header { display: flex; align-items: center; gap: 8px; padding: 10px 12px; background: ${BRAND.blue}; color: #fff; }
.pop header .title { flex: 1; font-weight: 600; font-size: 13px; letter-spacing: .2px; }
.pop header .dot { width: 8px; height: 8px; border-radius: 50%; background: ${BRAND.mint}; }
.pop header button { all: unset; cursor: pointer; width: 24px; height: 24px; border-radius: 6px; display: grid; place-items: center; font-size: 16px; }
.pop header button:hover, .pop header button:focus-visible { background: rgba(255,255,255,.18); outline: none; }
.pop .quote { margin: 12px 12px 0; padding: 8px 10px; border-left: 3px solid ${BRAND.mint}; background: #f2f6fa; color: #33475b; font-size: 12.5px; max-height: 96px; overflow: auto; }
.pop .body { padding: 12px; white-space: pre-wrap; }
.pop .body.error { color: #a4161a; }
.pop .actions { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 12px 12px; }
.pop .actions button {
  all: unset; cursor: pointer; padding: 6px 10px; border-radius: 8px; font-size: 12.5px; font-weight: 600;
  background: #e8f0f8; color: ${BRAND.blue};
}
.pop .actions button:hover, .pop .actions button:focus-visible { background: #d6e4f2; outline: 2px solid ${BRAND.blue}; outline-offset: 1px; }
.pop footer { padding: 8px 12px; font-size: 11.5px; color: #5b6b7b; background: #f7f9fb; border-top: 1px solid #e6ecf2; }
.pop footer a { color: ${BRAND.blue}; }
.skeleton { display: grid; gap: 8px; }
.skeleton span { height: 10px; border-radius: 6px; background: linear-gradient(90deg, #e8eef4, #f6f9fb, #e8eef4); background-size: 200% 100%; animation: sh 1.2s infinite; }
.skeleton span:nth-child(2) { width: 85%; } .skeleton span:nth-child(3) { width: 60%; }
@keyframes sh { to { background-position: -200% 0; } }
.pill {
  all: unset; position: fixed; right: 20px; bottom: 20px; z-index: 2147483645; cursor: pointer;
  display: flex; align-items: center; gap: 8px; padding: 10px 16px; border-radius: 999px;
  background: ${BRAND.blue}; color: #fff; font-weight: 600; font-size: 14px;
  box-shadow: 0 8px 24px rgba(0, 32, 64, .3);
}
.pill .badge { background: ${BRAND.mint}; color: ${BRAND.ink}; border-radius: 999px; padding: 1px 8px; font-size: 12px; }
.pill:hover, .pill:focus-visible { outline: 3px solid ${BRAND.mint}; outline-offset: 2px; }
.sel {
  all: unset; position: fixed; z-index: 2147483646; cursor: pointer; padding: 6px 10px; border-radius: 8px;
  background: ${BRAND.blue}; color: #fff; font-size: 12.5px; font-weight: 600; box-shadow: 0 6px 18px rgba(0,32,64,.3);
}
.sel:focus-visible { outline: 2px solid ${BRAND.mint}; }
.toast {
  position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2147483647;
  background: ${BRAND.ink}; color: #fff; padding: 10px 16px; border-radius: 10px; font-size: 13.5px;
  box-shadow: 0 8px 24px rgba(0,0,0,.25); max-width: calc(100vw - 32px);
}
@media (prefers-reduced-motion: reduce) { .skeleton span { animation: none; } }
`;

// Styles for the bits we place in the page itself (💡 buttons, fill highlight).
const PAGE_CSS = `
.visable-help {
  display: inline-flex !important; align-items: center; justify-content: center;
  width: 22px; height: 22px; margin: 0 0 0 6px !important; padding: 0 !important;
  border-radius: 50% !important; border: 1px solid #b9c8d8 !important; background: #f2f7fc !important;
  font-size: 12px !important; line-height: 1 !important; cursor: pointer; vertical-align: middle;
  color: ${BRAND.blue} !important; text-decoration: none !important;
}
.visable-help:hover, .visable-help:focus-visible { background: ${BRAND.mint} !important; border-color: ${BRAND.blue} !important; outline: none; }
.visable-filled { box-shadow: 0 0 0 3px rgba(26, 127, 75, .55) !important; background-color: #eefaf3 !important; }
`;

export interface PopoverAction {
  label: string;
  run: () => void;
}

export interface PopoverContent {
  title: string;
  quote?: string;
  state: 'loading' | 'text' | 'error';
  text?: string;
  /** Language code of `text`, for direction/lang attributes. */
  lang?: string;
  actions?: PopoverAction[];
  footer?: 'ai' | 'none';
}

export class Overlay {
  private host: HTMLElement;
  private shadow: ShadowRoot;
  private pop: HTMLElement | null = null;
  private popAnchor: Element | null = null;
  private pill: HTMLButtonElement | null = null;
  private sel: HTMLButtonElement | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private pageStyle: HTMLStyleElement;
  private onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && this.pop) {
      this.hidePopover(true);
    }
  };
  private onDocDown = (e: MouseEvent) => {
    if (!this.pop) return;
    const path = e.composedPath();
    if (path.includes(this.host) || (this.popAnchor && path.includes(this.popAnchor))) return;
    this.hidePopover();
  };

  constructor(private readonly doc: Document = document) {
    this.host = doc.createElement('visable-root');
    this.host.setAttribute(INJECTED_ATTR, 'root');
    this.shadow = this.host.attachShadow({ mode: 'open' });
    const style = doc.createElement('style');
    style.textContent = SHADOW_CSS;
    this.shadow.append(style);
    doc.documentElement.append(this.host);

    this.pageStyle = doc.createElement('style');
    this.pageStyle.setAttribute(INJECTED_ATTR, 'style');
    this.pageStyle.textContent = PAGE_CSS;
    doc.head.append(this.pageStyle);

    doc.addEventListener('keydown', this.onKey, true);
    doc.addEventListener('mousedown', this.onDocDown, true);
  }

  destroy(): void {
    this.doc.removeEventListener('keydown', this.onKey, true);
    this.doc.removeEventListener('mousedown', this.onDocDown, true);
    this.host.remove();
    this.pageStyle.remove();
  }

  // ---- popover -----------------------------------------------------------

  showPopover(anchor: Element, content: PopoverContent): void {
    if (!this.pop) {
      this.pop = this.doc.createElement('div');
      this.pop.className = 'pop';
      this.pop.setAttribute('role', 'dialog');
      this.pop.setAttribute('aria-live', 'polite');
      this.shadow.append(this.pop);
    }
    this.popAnchor = anchor;
    this.renderPopover(content);
    this.place(this.pop, anchor.getBoundingClientRect());
  }

  updatePopover(content: PopoverContent): void {
    if (this.pop && this.popAnchor) {
      this.renderPopover(content);
      this.place(this.pop, this.popAnchor.getBoundingClientRect());
    }
  }

  isPopoverFor(anchor: Element): boolean {
    return Boolean(this.pop) && this.popAnchor === anchor;
  }

  hidePopover(restoreFocus = false): void {
    const anchor = this.popAnchor;
    this.pop?.remove();
    this.pop = null;
    this.popAnchor = null;
    if (restoreFocus && anchor instanceof HTMLElement) anchor.focus();
  }

  private renderPopover(c: PopoverContent): void {
    const pop = this.pop!;
    pop.replaceChildren();
    pop.setAttribute('aria-label', c.title);

    const header = this.el('header');
    header.append(this.el('span', 'dot'), this.el('span', 'title', c.title));
    const close = this.el('button', undefined, '✕') as HTMLButtonElement;
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', () => this.hidePopover(true));
    header.append(close);
    pop.append(header);

    if (c.quote) pop.append(this.el('div', 'quote', c.quote));

    const body = this.el('div', 'body');
    if (c.state === 'loading') {
      const sk = this.el('div', 'skeleton');
      sk.append(this.el('span'), this.el('span'), this.el('span'));
      sk.setAttribute('aria-label', 'Loading');
      body.append(sk);
    } else {
      body.textContent = c.text ?? '';
      if (c.state === 'error') body.classList.add('error');
      if (c.lang) {
        body.lang = c.lang;
        body.dir = isRtl(c.lang) ? 'rtl' : 'ltr';
      }
    }
    pop.append(body);

    if (c.actions?.length && c.state !== 'loading') {
      const actions = this.el('div', 'actions');
      for (const a of c.actions) {
        const b = this.el('button', undefined, a.label) as HTMLButtonElement;
        b.addEventListener('click', a.run);
        actions.append(b);
      }
      pop.append(actions);
    }

    if (c.footer !== 'none') {
      const f = this.el('footer');
      f.append('AI-generated help, not immigration advice. Always check the official ');
      const a = this.el('a', undefined, 'IRCC instruction guides') as HTMLAnchorElement;
      a.href = 'https://www.canada.ca/en/immigration-refugees-citizenship/services/application/application-forms-guides.html';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      f.append(a, '.');
      pop.append(f);
    }
  }

  private place(el: HTMLElement, rect: DOMRect): void {
    const vw = this.doc.documentElement.clientWidth || window.innerWidth;
    const vh = this.doc.documentElement.clientHeight || window.innerHeight;
    const width = Math.min(380, vw - 24);
    const left = Math.min(Math.max(12, rect.left), vw - width - 12);
    el.style.left = `${left}px`;
    const height = el.offsetHeight || 180;
    let top = rect.bottom + 8;
    if (top + height > vh - 12 && rect.top - height - 8 > 12) top = rect.top - height - 8;
    el.style.top = `${Math.max(12, Math.min(top, vh - height - 12))}px`;
  }

  // ---- autofill pill -------------------------------------------------------

  showFillPill(count: number, onClick: () => void): void {
    if (!this.pill) {
      this.pill = this.el('button', 'pill') as HTMLButtonElement;
      this.shadow.append(this.pill);
    }
    this.pill.replaceChildren('⚡ Fill my info ', this.el('span', 'badge', String(count)));
    this.pill.setAttribute('aria-label', `Fill ${count} fields with my saved information`);
    this.pill.onclick = onClick;
  }

  hideFillPill(): void {
    this.pill?.remove();
    this.pill = null;
  }

  // ---- selection translate button ------------------------------------------

  showSelectionButton(rect: DOMRect, languageCode: string, onClick: () => void): void {
    this.hideSelectionButton();
    const lang = findLanguage(languageCode);
    this.sel = this.el('button', 'sel', `🌐 Translate → ${lang?.native ?? 'English'}`) as HTMLButtonElement;
    this.sel.addEventListener('mousedown', (e) => e.preventDefault()); // keep the selection
    this.sel.addEventListener('click', () => {
      this.hideSelectionButton();
      onClick();
    });
    this.shadow.append(this.sel);
    const top = rect.top - 40 > 8 ? rect.top - 40 : rect.bottom + 8;
    this.sel.style.top = `${top}px`;
    this.sel.style.left = `${Math.max(8, rect.left)}px`;
  }

  hideSelectionButton(): void {
    this.sel?.remove();
    this.sel = null;
  }

  // ---- toast ---------------------------------------------------------------

  toast(message: string, ms = 3500): void {
    this.shadow.querySelector('.toast')?.remove();
    clearTimeout(this.toastTimer);
    const t = this.el('div', 'toast', message);
    t.setAttribute('role', 'status');
    this.shadow.append(t);
    this.toastTimer = setTimeout(() => t.remove(), ms);
  }

  private el(tag: string, className?: string, text?: string): HTMLElement {
    const e = this.doc.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }
}

/** Create the inline 💡 button placed in the page next to a question. */
export function createHelpButton(doc: Document, questionText: string): HTMLElement {
  const b = doc.createElement('span');
  b.className = 'visable-help';
  b.setAttribute(INJECTED_ATTR, 'help');
  b.setAttribute('role', 'button');
  b.setAttribute('tabindex', '0');
  b.setAttribute('aria-label', `Explain: ${questionText.slice(0, 80)}`);
  b.title = 'Visable: explain this question';
  b.textContent = '💡';
  return b;
}
