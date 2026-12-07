import { LANGUAGES } from '../../../shared/languages';
import { sendAi } from '../../lib/messages';
import {
  clearProfile,
  getAiSettings,
  getPreferences,
  getProfile,
  PROFILE_FIELDS,
  setAiSettings,
  setPreferences,
  setProfile,
  type Preferences,
  type Profile,
} from '../../lib/settings';

declare const __PROXY_URL__: string;
const HAS_PROXY = __PROXY_URL__.trim() !== '';
const KEY_PLACEHOLDER = HAS_PROXY ? 'Leave empty to use the Visable service' : 'Paste your Gemini API key';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let statusTimer: ReturnType<typeof setTimeout> | undefined;
function status(message: string, kind: 'ok' | 'error' | '' = 'ok'): void {
  const el = $('status');
  el.textContent = message;
  el.className = `status ${kind}`;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => (el.textContent = ''), 4000);
}

// ---- tabs -------------------------------------------------------------------

function selectTab(name: 'features' | 'profile' | 'settings'): void {
  for (const n of ['features', 'profile', 'settings'] as const) {
    $(`tab-${n}`).setAttribute('aria-selected', String(n === name));
    $(`panel-${n}`).hidden = n !== name;
  }
}

function initTabs(): void {
  for (const n of ['features', 'profile', 'settings'] as const) {
    $(`tab-${n}`).addEventListener('click', () => selectTab(n));
  }
  document.querySelectorAll<HTMLElement>('[data-goto]').forEach((a) =>
    a.addEventListener('click', (e) => {
      e.preventDefault();
      selectTab(a.dataset.goto as 'profile' | 'settings');
    }),
  );
}

// ---- features ---------------------------------------------------------------

function renderEnabled(enabled: boolean): void {
  $('off-note').hidden = enabled;
  $('panel-features').classList.toggle('disabled', !enabled);
}

async function initFeatures(prefs: Preferences): Promise<void> {
  const select = $<HTMLSelectElement>('language');
  for (const l of LANGUAGES) {
    const opt = document.createElement('option');
    opt.value = l.code;
    opt.textContent = l.code === 'en' ? 'English' : `${l.native} · ${l.name}`;
    select.append(opt);
  }
  select.value = prefs.language;
  select.addEventListener('change', async () => {
    await setPreferences({ language: select.value });
    status('Language updated');
  });

  const toggles: (keyof Preferences)[] = ['enabled', 'help', 'translate', 'autofill'];
  for (const key of toggles) {
    const input = $<HTMLInputElement>(key);
    input.checked = Boolean(prefs[key]);
    input.addEventListener('change', async () => {
      await setPreferences({ [key]: input.checked });
      if (key === 'enabled') renderEnabled(input.checked);
      status(`${input.closest('label')?.querySelector('.sr')?.textContent ?? 'Setting'}: ${input.checked ? 'on' : 'off'}`);
    });
  }
  renderEnabled(prefs.enabled);
}

// ---- profile ----------------------------------------------------------------

function initProfile(profile: Profile): void {
  const form = $<HTMLFormElement>('profile-form');
  for (const key of PROFILE_FIELDS) {
    const input = form.elements.namedItem(key) as HTMLInputElement | null;
    if (input) input.value = profile[key] ?? '';
  }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const next: Profile = {};
    for (const key of PROFILE_FIELDS) {
      const input = form.elements.namedItem(key) as HTMLInputElement | null;
      if (input) next[key] = input.value;
    }
    if (next.email && !/^\S+@\S+\.\S+$/.test(next.email)) {
      status('That email address doesn’t look right.', 'error');
      return;
    }
    await setProfile(next);
    status('Saved on this computer.');
  });
  $('clear-profile').addEventListener('click', async () => {
    if (!confirm('Delete all saved personal information from this computer?')) return;
    await clearProfile();
    form.reset();
    status('Your info was deleted.');
  });
}

// ---- AI settings ------------------------------------------------------------

function renderAiMode(hasKey: boolean): void {
  const el = $('ai-mode');
  el.classList.toggle('warn', !hasKey && !HAS_PROXY);
  el.textContent = hasKey
    ? 'Using your own Gemini key. Requests go straight from your browser to Google. Only question text is sent, never your saved info.'
    : HAS_PROXY
      ? 'Using the Visable service. No setup needed. Only question text is sent, never your saved info.'
      : 'No API key yet. Explanations and translation stay off until you add your own Gemini key below. Autofill works without one.';
  const help = $('key-help');
  const link = help.querySelector('a')!;
  help.replaceChildren(
    HAS_PROXY
      ? 'Optional. Use your own key if the Visable service is busy. Stored only on this computer. Get one at '
      : 'Stored only on this computer and used only for your own requests. Get a free key at ',
    link,
    '.',
  );
}

async function initAi(): Promise<void> {
  const ai = await getAiSettings();
  const input = $<HTMLInputElement>('api-key');
  input.placeholder = KEY_PLACEHOLDER;
  if (ai.apiKey) input.placeholder = '•••••••••••••••• (saved)';
  renderAiMode(Boolean(ai.apiKey));

  $('save-key').addEventListener('click', async () => {
    const key = input.value.trim();
    if (!/^[A-Za-z0-9_\-]{30,}$/.test(key)) {
      status('That doesn’t look like a Gemini API key.', 'error');
      return;
    }
    await setAiSettings({ apiKey: key });
    input.value = '';
    input.placeholder = '•••••••••••••••• (saved)';
    renderAiMode(true);
    status('Key saved. Press Test to check it.');
  });

  $('remove-key').addEventListener('click', async () => {
    await setAiSettings({ apiKey: '' });
    input.value = '';
    input.placeholder = KEY_PLACEHOLDER;
    renderAiMode(false);
    status(HAS_PROXY ? 'Key removed. Using the Visable service.' : 'Key removed. AI features are off until you add a key.');
  });

  $('test').addEventListener('click', async () => {
    status('Testing…', '');
    const res = await sendAi({ type: 'testConnection' });
    if (res.ok) status(`Working (${res.via === 'own-key' ? 'your key' : 'Visable service'}): “${res.text.slice(0, 60)}”`);
    else status(res.error, 'error');
  });
}

async function main(): Promise<void> {
  initTabs();
  const [prefs, profile] = await Promise.all([getPreferences(), getProfile()]);
  await initFeatures(prefs);
  initProfile(profile);
  await initAi();
  if (!HAS_PROXY && !(await getAiSettings()).apiKey) $('key-nudge').hidden = false;
}

void main();
