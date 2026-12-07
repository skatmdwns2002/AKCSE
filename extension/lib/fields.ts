// Finding form questions on IRCC pages and matching inputs to profile fields.
import type { ProfileKey } from './settings';

/** Attribute we put on every element Visable injects into the page. */
export const INJECTED_ATTR = 'data-visable';

export type FormControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export interface Question {
  /** Element that carries the question text (label, legend, ...). */
  element: HTMLElement;
  /** Clean question text. */
  text: string;
  /** Associated control, when we can find one. */
  control: FormControl | null;
}

const SKIPPED_INPUT_TYPES = new Set([
  'hidden', 'submit', 'button', 'reset', 'image', 'file', 'password',
]);

/** Text of an element without anything Visable injected, whitespace-collapsed. */
export function cleanText(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll(`[${INJECTED_ATTR}]`).forEach((n) => n.remove());
  // Drop "(required)" style decorations IRCC adds visually.
  return (clone.textContent ?? '')
    .replace(/\s+/g, ' ')
    .replace(/\(\s*(required|obligatoire)\s*\)/gi, '')
    .replace(/^\*\s*|\s*\*$/g, '')
    .trim();
}

export function isFillable(el: Element | null): el is FormControl {
  if (!el) return false;
  if (el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) {
    return !el.disabled;
  }
  if (el instanceof HTMLInputElement) {
    return !el.disabled && !el.readOnly && !SKIPPED_INPUT_TYPES.has(el.type);
  }
  return false;
}

function controlForLabel(label: HTMLLabelElement, root: ParentNode): FormControl | null {
  const byFor = label.htmlFor ? (root as Document).getElementById?.(label.htmlFor) ?? null : null;
  const control = byFor ?? label.control ?? label.querySelector('input, select, textarea');
  return control instanceof HTMLInputElement ||
    control instanceof HTMLSelectElement ||
    control instanceof HTMLTextAreaElement
    ? control
    : null;
}

/** Visible-ish check that also works in test DOMs without layout. */
function isHidden(el: HTMLElement): boolean {
  if (el.closest('[hidden], [aria-hidden="true"]')) return true;
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  return style?.display === 'none' || style?.visibility === 'hidden';
}

/**
 * Find the questions on a page: <label>s, <legend>s of fieldsets (radio/checkbox
 * groups) and elements referenced by aria-labelledby.
 */
export function findQuestions(root: Document | HTMLElement = document): Question[] {
  const seen = new Set<Element>();
  const out: Question[] = [];

  const push = (element: HTMLElement, control: FormControl | null) => {
    if (seen.has(element) || element.closest(`[${INJECTED_ATTR}]`)) return;
    seen.add(element);
    if (isHidden(element)) return;
    const text = cleanText(element);
    if (text.length < 3 || text.length > 600) return;
    // Skip bare option labels for radios/checkboxes ("Yes", "No", "Male"...):
    // the group's <legend> is the real question.
    if (
      element.tagName === 'LABEL' &&
      control instanceof HTMLInputElement &&
      ['radio', 'checkbox'].includes(control.type) &&
      text.split(' ').length <= 3
    ) {
      return;
    }
    out.push({ element, text, control });
  };

  root.querySelectorAll<HTMLLabelElement>('label').forEach((label) => {
    push(label, controlForLabel(label, label.ownerDocument));
  });

  root.querySelectorAll<HTMLLegendElement>('fieldset > legend').forEach((legend) => {
    const first = legend.parentElement?.querySelector('input, select, textarea') ?? null;
    push(legend, isFillable(first) ? first : null);
  });

  root.querySelectorAll<HTMLElement>('[aria-labelledby]').forEach((ctrl) => {
    const ids = ctrl.getAttribute('aria-labelledby')?.split(/\s+/) ?? [];
    const labelEl = ids.length ? ctrl.ownerDocument.getElementById(ids[0]!) : null;
    if (labelEl) push(labelEl, isFillable(ctrl) ? ctrl : null);
  });

  return out;
}

/** Nearby help text (hint/description) that helps the AI explain a question. */
export function contextFor(question: Question): string {
  const parts: string[] = [];
  const control = question.control;
  const describedBy = control?.getAttribute('aria-describedby')?.split(/\s+/) ?? [];
  for (const id of describedBy) {
    const el = question.element.ownerDocument.getElementById(id);
    if (el) parts.push(cleanText(el));
  }
  if (control instanceof HTMLSelectElement) {
    const opts = [...control.options].map((o) => o.text.trim()).filter(Boolean).slice(1, 12);
    if (opts.length) parts.push(`Options: ${opts.join('; ')}`);
  }
  const heading = question.element.closest('section, fieldset, form')?.querySelector('h1, h2, h3');
  if (heading) parts.push(`Section: ${cleanText(heading)}`);
  return parts.filter(Boolean).join(' | ').slice(0, 1200);
}

// ---------------------------------------------------------------------------
// Profile matching
// ---------------------------------------------------------------------------

const AUTOCOMPLETE_MAP: Record<string, ProfileKey> = {
  'given-name': 'givenName',
  'additional-name': 'middleName',
  'family-name': 'familyName',
  bday: 'dateOfBirth',
  email: 'email',
  tel: 'phone',
  'tel-national': 'phone',
  'street-address': 'streetAddress',
  'address-line1': 'streetAddress',
  'address-level2': 'city',
  'address-level1': 'province',
  'postal-code': 'postalCode',
  country: 'country',
  'country-name': 'country',
};

// Order matters: more specific patterns first. English + French.
const LABEL_PATTERNS: [ProfileKey, RegExp][] = [
  ['citizenship', /citizenship|nationality|citoyennet[eé]|nationalit[eé]/i],
  ['middleName', /\bmiddle name|second pr[eé]nom/i],
  ['familyName', /\b(family name|surname|last name)|nom de famille/i],
  ['givenName', /\b(given name|first name)|pr[eé]nom/i],
  ['dateOfBirth', /\b(date of birth|birth ?date)|date de naissance/i],
  ['email', /e-?mail|courriel/i],
  ['phone', /\b(tele?phone|phone|mobile|cell)|num[eé]ro de t[eé]l/i],
  ['postalCode', /\b(postal|zip) ?code|code postal/i],
  ['streetAddress', /\b(street( address| name)?|address line ?1|mailing address)|adresse/i],
  ['province', /\b(province|state)\b|province|[eé]tat\b/i],
  ['city', /\b(city|town)\b|ville|municipalit[eé]/i],
  ['country', /^(country|pays)(\s*(\/|or)\s*territory)?$|country of residence|pays de r[eé]sidence/i],
];

// Labels that look like a match but are about someone/something else.
const EXCLUDE_PATTERNS =
  /\b(spouse|partner|mother|father|parent|child|sibling|employer|school|institution|contact person|representative|emergency|birth ?place|place of birth|city of birth|country of birth|previous|former|maiden)\b|conjoint|m[eè]re|p[eè]re|enfant|employeur|[eé]cole|lieu de naissance/i;

const NAME_TOKENS: [ProfileKey, string[]][] = [
  ['citizenship', ['citizenship', 'nationality', 'citoyennete']],
  ['middleName', ['middlename', 'middle_name', 'middle-name', 'mname']],
  ['familyName', ['familyname', 'family_name', 'family-name', 'lastname', 'last_name', 'last-name', 'surname', 'lname']],
  ['givenName', ['givenname', 'given_name', 'given-name', 'firstname', 'first_name', 'first-name', 'fname']],
  ['dateOfBirth', ['dateofbirth', 'date_of_birth', 'date-of-birth', 'birthdate', 'dob']],
  ['email', ['email', 'courriel']],
  ['phone', ['phone', 'telephone', 'mobile']],
  ['postalCode', ['postalcode', 'postal_code', 'postal-code', 'zipcode', 'zip']],
  ['streetAddress', ['streetaddress', 'street_address', 'address1', 'addressline1', 'street']],
  ['province', ['province', 'state']],
  ['city', ['city', 'town']],
];

/** Decide which profile field (if any) a control should receive. */
export function matchProfileKey(control: FormControl, labelText: string): ProfileKey | null {
  if (control instanceof HTMLInputElement && ['radio', 'checkbox', 'number', 'range', 'color'].includes(control.type)) {
    return null;
  }
  if (EXCLUDE_PATTERNS.test(labelText)) return null;

  const autocomplete = control.getAttribute('autocomplete')?.trim().toLowerCase().split(/\s+/).pop();
  if (autocomplete && AUTOCOMPLETE_MAP[autocomplete]) return AUTOCOMPLETE_MAP[autocomplete]!;

  if (control instanceof HTMLInputElement && control.type === 'email') return 'email';
  if (control instanceof HTMLInputElement && control.type === 'tel') return 'phone';

  for (const [key, pattern] of LABEL_PATTERNS) {
    if (pattern.test(labelText)) return key;
  }

  const ident = `${control.name} ${control.id}`.toLowerCase();
  if (EXCLUDE_PATTERNS.test(ident.replace(/[_-]/g, ' '))) return null;
  for (const [key, tokens] of NAME_TOKENS) {
    if (tokens.some((t) => ident.includes(t))) return key;
  }
  return null;
}
