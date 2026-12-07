// Typed access to extension storage.
//
// Where things live, and why:
// - Preferences (toggles, language) -> chrome.storage.sync. No personal data,
//   so it is fine to follow the user across their Chrome profiles.
// - Profile (name, date of birth, address...) -> chrome.storage.local ONLY.
//   It never leaves this device and is never sent to the AI.
// - AI settings (optional own Gemini key) -> chrome.storage.local ONLY.

export interface Preferences {
  /** Master switch. When false, Visable does nothing on IRCC pages. */
  enabled: boolean;
  help: boolean;
  translate: boolean;
  autofill: boolean;
  /** Language code for explanations and translations (see shared/languages). */
  language: string;
}

export const PROFILE_FIELDS = [
  'givenName',
  'middleName',
  'familyName',
  'dateOfBirth',
  'email',
  'phone',
  'streetAddress',
  'city',
  'province',
  'postalCode',
  'country',
  'citizenship',
] as const;

export type ProfileKey = (typeof PROFILE_FIELDS)[number];
export type Profile = Partial<Record<ProfileKey, string>>;

export interface AiSettings {
  /** The user's own Gemini key. Empty by default: no AI calls until the user adds one
   *  (unless the extension was built with a shared proxy). */
  apiKey: string;
  model: string;
}

export const DEFAULT_PREFERENCES: Preferences = {
  enabled: true,
  help: true,
  translate: true,
  autofill: true,
  language: 'en',
};

export const DEFAULT_AI: AiSettings = { apiKey: '', model: '' };

export const KEYS = {
  prefs: 'visable:prefs',
  profile: 'visable:profile',
  ai: 'visable:ai',
} as const;

export async function getPreferences(): Promise<Preferences> {
  const got = await chrome.storage.sync.get(KEYS.prefs);
  return { ...DEFAULT_PREFERENCES, ...(got[KEYS.prefs] as Partial<Preferences> | undefined) };
}

export async function setPreferences(patch: Partial<Preferences>): Promise<Preferences> {
  const next = { ...(await getPreferences()), ...patch };
  await chrome.storage.sync.set({ [KEYS.prefs]: next });
  return next;
}

export async function getProfile(): Promise<Profile> {
  const got = await chrome.storage.local.get(KEYS.profile);
  return (got[KEYS.profile] as Profile | undefined) ?? {};
}

export async function setProfile(profile: Profile): Promise<void> {
  const cleaned: Profile = {};
  for (const key of PROFILE_FIELDS) {
    const value = profile[key]?.trim();
    if (value) cleaned[key] = value;
  }
  await chrome.storage.local.set({ [KEYS.profile]: cleaned });
}

export async function clearProfile(): Promise<void> {
  await chrome.storage.local.remove(KEYS.profile);
}

export async function getAiSettings(): Promise<AiSettings> {
  const got = await chrome.storage.local.get(KEYS.ai);
  return { ...DEFAULT_AI, ...(got[KEYS.ai] as Partial<AiSettings> | undefined) };
}

export async function setAiSettings(patch: Partial<AiSettings>): Promise<AiSettings> {
  const next = { ...(await getAiSettings()), ...patch };
  await chrome.storage.local.set({ [KEYS.ai]: next });
  return next;
}

export function hasProfile(profile: Profile): boolean {
  return PROFILE_FIELDS.some((k) => Boolean(profile[k]));
}
