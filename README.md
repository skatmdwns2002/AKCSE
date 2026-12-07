# Visable: your visa, made simple

Visable is a Chrome extension that helps international students fill in Canada's IRCC study permit forms. Ideation started from ABLERun's Seoul University AI Startup Bootcamp as team Taebong-ro AI (Sungmin Kim, Kyungjun Lee, Intaek Park, Sungmin Kim2, and Minjae Kim) and built as Team AKCSE's UVEC 2025 hackathon project (Paul Kim, Jun Lee, Katy Kim, Yoon Kim). This is the v1 rebuild.

On IRCC pages it gives students:

| Feature | What it does |
|---|---|
| 💡 **Explain questions** | A 💡 button next to every form question. Click it for a short, plain-language explanation in the student's own language. |
| 🌐 **Translate** | Select any text on an IRCC page to translate it. 21 languages, including Korean, Chinese, Hindi, Punjabi, Vietnamese, Tagalog and Farsi. |
| ⚡ **Fill my info** | Fills empty fields (name, date of birth, address, citizenship…) from info saved once in the popup. It never overwrites anything the student typed, and it skips fields about other people (spouse, parents…). |
| **On/off toggles** | A master switch plus a switch for each feature. Changes apply instantly to open IRCC tabs. |

> Visable is not affiliated with IRCC or the Government of Canada. Explanations are AI-generated and are not immigration or legal advice.

## Repository layout

```
extension/   Chrome extension (TypeScript, WXT, Manifest V3)
proxy/       Cloudflare Worker that holds the Gemini API key
shared/      Code used by both: prompts, Gemini client, language list
prototype/   Original hackathon code and presentation (kept for reference)
```

## How it works

```
IRCC page ──(question text only)──▶ extension background ──▶ Gemini, with the student's own key   (default)
                                                       └──▶ Visable proxy ──▶ Gemini              (optional, only if built in)
```

- **The API key is empty by default.** A fresh install contains no key and no shared service, so nobody else's API usage is ever spent. Explanations and translation stay off, with a prompt to add a key, until each student pastes their own free Gemini key under *Settings*. Autofill works without a key.
- **All AI calls happen in the background service worker**, never in the IRCC page, so the key is never exposed to the page. The key is stored only on the student's computer.
- **Optional shared proxy (`proxy/`).** If the team later decides to pay for students' requests, deploy the proxy and build with `WXT_PROXY_URL`. It holds the key server-side, builds prompts itself (only `/v1/explain` and `/v1/translate`), rate-limits by IP and caches answers for 7 days. Without `WXT_PROXY_URL`, the extension has no permission to contact it at all.

## Privacy

| Data | Stored where | Sent anywhere? |
|---|---|---|
| Personal info (name, DOB, address…) | `chrome.storage.local`, on this computer only | **Never.** Used only to fill fields locally. |
| Own Gemini key | `chrome.storage.local` | Only to Google, as a request header |
| Preferences (toggles, language) | `chrome.storage.sync` | Chrome sync (contains no personal data) |
| Question / selected text | Not stored | Sent to the proxy or Gemini to be explained/translated |

The end-to-end test checks that no saved personal data ever appears in an AI prompt.

## Getting started

Requires Node 20+.

### 1. Run the extension

```bash
cd extension
npm install
npm run dev        # opens Chrome with the extension loaded and hot reload
# or
npm run build      # then chrome://extensions → Developer mode → Load unpacked → extension/.output/chrome-mv3
```

Then open the popup → *Settings* and paste your own Gemini key from [Google AI Studio](https://aistudio.google.com/apikey). The default build is what you'd publish: every user supplies their own key.

### 2. (Optional) Deploy a shared proxy

Skip this unless the team wants to cover students' AI usage with one key. **It spends the key owner's quota.**

```bash
cd proxy
npm install
npx wrangler login
npx wrangler secret put GEMINI_API_KEY      # paste the team's key
npm run deploy                               # prints https://visable-proxy.<account>.workers.dev
```

Then build the extension against it (without this variable, the build has no proxy):

```bash
cd extension
WXT_PROXY_URL=https://visable-proxy.<account>.workers.dev npm run build
npm run zip                                  # upload this zip to the Chrome Web Store
```

After the Chrome Web Store assigns the extension ID, set `ALLOWED_EXTENSION_IDS` in `proxy/wrangler.toml` and redeploy. Also **set a spending cap or budget alert on the Gemini key** in Google Cloud. The origin check stops casual misuse but isn't authentication; the rate limit and the quota cap are the real limits.

The model is set by `GEMINI_MODEL` in `wrangler.toml` (default `gemini-3.5-flash-lite`).

## Tests

```bash
cd extension && npm test && npm run compile     # 36 unit tests + typecheck
cd proxy && npm test && npm run compile         # 8 proxy tests + typecheck
cd extension && npx playwright install chromium && npm run test:e2e
```

`test:e2e` loads the built extension in Chromium and serves a fake IRCC form at `https://ircc.canada.ca/…`. It then runs the real proxy code with a fake model, and covers 24 checks: 💡 buttons, explanations, translation, autofill, live toggles, the popup, and the privacy check. Screenshots go to `extension/e2e/screenshots/`.

## Known gaps / next steps

- **Tune against the live IRCC portal.** The portal requires a sign-in, so question detection was built on standard HTML form patterns and tested on a mock form. Before release, someone with an IRCC account should walk through a real study permit application and adjust `extension/lib/fields.ts` where needed.
- **UI text is English only.** Explanations and translations follow the chosen language, but the popup and button labels don't yet.
- **Split date fields** (separate Year/Month/Day dropdowns) aren't autofilled yet.
- **Chrome Web Store listing** needs a privacy policy page (the table above is a good start), screenshots and a support contact.
