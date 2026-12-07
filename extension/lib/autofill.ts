// Filling IRCC form controls from the locally saved profile.
// Rules: only fill empty fields, never overwrite what the user typed,
// and fire the events frameworks (Angular/React) listen for.
import { findQuestions, isFillable, matchProfileKey, type FormControl } from './fields';
import type { Profile, ProfileKey } from './settings';

const COUNTRY_ALIASES: Record<string, string[]> = {
  'korea, south': ['south korea', 'korea', 'republic of korea', 'korea, republic of', 'kor', 'kr'],
  china: ["people's republic of china", 'prc', 'chn', 'cn', 'china'],
  'united states of america': ['usa', 'us', 'united states', 'america'],
  'united kingdom': ['uk', 'great britain', 'britain', 'gbr', 'gb', 'england'],
  india: ['ind', 'in'],
  philippines: ['phl', 'ph', 'the philippines'],
  'viet nam': ['vietnam', 'vnm', 'vn'],
  iran: ['islamic republic of iran', 'irn', 'ir'],
  nigeria: ['nga', 'ng'],
  pakistan: ['pak', 'pk'],
  bangladesh: ['bgd', 'bd'],
  nepal: ['npl', 'np'],
  brazil: ['bra', 'br', 'brasil'],
  mexico: ['mex', 'mx', 'méxico'],
  canada: ['can', 'ca'],
};

function norm(s: string): string {
  return s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
}

/** All spellings that should match a country value. */
export function countryVariants(value: string): string[] {
  const v = norm(value);
  for (const [canonical, aliases] of Object.entries(COUNTRY_ALIASES)) {
    const all = [canonical, ...aliases].map(norm);
    if (all.includes(v)) return all;
  }
  return [v];
}

/** Format an ISO date (YYYY-MM-DD) for a given control. IRCC uses YYYY-MM-DD. */
export function formatDate(iso: string, control: FormControl): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const placeholder = (control.getAttribute('placeholder') ?? '').toLowerCase();
  if (/dd\W?mm\W?yyyy/.test(placeholder)) return `${m[3]}/${m[2]}/${m[1]}`;
  if (/mm\W?dd\W?yyyy/.test(placeholder)) return `${m[2]}/${m[3]}/${m[1]}`;
  return iso;
}

function setNativeValue(el: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) setter.call(el, value);
  else el.value = value;
}

function fire(el: Element): void {
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  el.dispatchEvent(new Event('blur', { bubbles: true }));
}

function selectOption(select: HTMLSelectElement, value: string, key: ProfileKey): boolean {
  const wanted = key === 'country' || key === 'citizenship' ? countryVariants(value) : [norm(value)];
  const option = [...select.options].find(
    (o) => o.value && (wanted.includes(norm(o.text)) || wanted.includes(norm(o.value))),
  );
  if (!option) return false;
  select.value = option.value;
  fire(select);
  return true;
}

export function isEmpty(control: FormControl): boolean {
  if (control instanceof HTMLSelectElement) {
    return control.selectedIndex <= 0 || !control.value;
  }
  return control.value.trim() === '';
}

export interface FillCandidate {
  control: FormControl;
  key: ProfileKey;
}

/** Controls on the page we could fill, empty or not. */
export function findCandidates(root: Document | HTMLElement = document): FillCandidate[] {
  const out: FillCandidate[] = [];
  const seen = new Set<FormControl>();
  for (const q of findQuestions(root)) {
    if (!q.control || !isFillable(q.control) || seen.has(q.control)) continue;
    const key = matchProfileKey(q.control, q.text);
    if (key) {
      seen.add(q.control);
      out.push({ control: q.control, key });
    }
  }
  return out;
}

export interface FillReport {
  filled: FillCandidate[];
  /** Had a value already, so left untouched. */
  skippedFilled: FillCandidate[];
  /** Profile has a value but the control couldn't take it (e.g. no matching option). */
  failed: FillCandidate[];
}

export function fillPage(profile: Profile, root: Document | HTMLElement = document): FillReport {
  const report: FillReport = { filled: [], skippedFilled: [], failed: [] };
  for (const cand of findCandidates(root)) {
    const value = profile[cand.key];
    if (!value) continue;
    const { control } = cand;
    if (!isEmpty(control)) {
      report.skippedFilled.push(cand);
      continue;
    }
    if (control instanceof HTMLSelectElement) {
      (selectOption(control, value, cand.key) ? report.filled : report.failed).push(cand);
      continue;
    }
    const v = cand.key === 'dateOfBirth' ? formatDate(value, control) : value;
    setNativeValue(control, v);
    fire(control);
    report.filled.push(cand);
  }
  return report;
}
