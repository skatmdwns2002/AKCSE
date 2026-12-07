// End-to-end test: loads the built extension in Chromium, serves a fake IRCC
// form at https://ircc.canada.ca/..., and talks to a local mock proxy that runs
// the real proxy code with a fake model. Run: npm run test:e2e
const { chromium } = require('playwright');
const fs = require('fs');
const { spawn } = require('child_process');
const path = require('path');

const EXT = path.resolve(__dirname, '../.output/chrome-mv3');
const FORM = fs.readFileSync(path.join(__dirname, 'fake-ircc-form.html'), 'utf8');
const shots = path.join(__dirname, 'screenshots');
fs.mkdirSync(shots, { recursive: true });

function check(cond, msg) {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!cond) process.exitCode = 1;
}

(async () => {
  const proxy = spawn(path.join(__dirname, '../node_modules/.bin/tsx'), [path.join(__dirname, 'mock-proxy.ts')], {
    stdio: ['ignore', 'inherit', 'inherit'],
    detached: true,
  });
  const stopProxy = () => {
    try {
      process.kill(-proxy.pid);
    } catch {}
  };
  process.on('exit', stopProxy);
  await new Promise((r) => setTimeout(r, 3000));
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1100, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await ctx.route('https://ircc.canada.ca/**', (r) => r.fulfill({ body: FORM, contentType: 'text/html' }));

  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = new URL(sw.url()).host;
  console.log('extension id', extId);

  await sw.evaluate(async () => {
    await chrome.storage.sync.set({ 'visable:prefs': { enabled: true, help: true, translate: true, autofill: true, language: 'ko' } });
    await chrome.storage.local.set({
      'visable:profile': { givenName: 'Minji', familyName: 'Kim', dateOfBirth: '2003-04-09', email: 'minji@example.com', citizenship: 'South Korea' },
    });
  });

  const page = await ctx.newPage();
  page.on('console', (m) => m.type() === 'error' && console.log('page error:', m.text()));
  await page.goto('https://ircc.canada.ca/en/study-permit/form');
  await page.waitForSelector('[data-visable="help"]', { timeout: 10000 });

  const helpCount = await page.locator('[data-visable="help"]').count();
  check(helpCount === 7, `7 💡 buttons (6 labels + 1 legend, radio options skipped): got ${helpCount}`);

  // 1. Explain
  await page.locator('label[for="fam"] [data-visable="help"]').click();
  const pop = page.locator('visable-root .pop');
  await pop.locator('.body').filter({ hasText: 'MOCK EXPLANATION' }).waitFor({ timeout: 10000 });
  const body = await pop.locator('.body').innerText();
  check(body.includes('"Family name(s)"'), `explanation uses cleaned question text: ${body.slice(0, 70)}`);
  check(await page.evaluate(() => document.activeElement?.id !== 'fam'), 'clicking 💡 did not focus the input');
  check((await page.locator('#fam').inputValue()) === '', 'label text unchanged / input untouched');
  await page.screenshot({ path: path.join(shots, '1-explain.png') });

  // 2. Translate the question from the popover
  await pop.getByText('Show question in 한국어').click();
  await pop.locator('.body').filter({ hasText: '[KO]' }).waitFor({ timeout: 10000 });
  check((await pop.locator('.title').innerText()).includes('한국어'), 'translation popover in Korean');
  await page.screenshot({ path: path.join(shots, '2-translate.png') });
  await page.keyboard.press('Escape');
  check((await pop.count()) === 0, 'Escape closes popover');

  // 3. Select text -> translate button
  await page.locator('p').first().selectText();
  await page.mouse.up();
  const sel = page.locator('visable-root .sel');
  await sel.waitFor({ timeout: 5000 });
  check((await sel.innerText()).includes('한국어'), 'selection translate button shown');
  await sel.click();
  await pop.locator('.body').filter({ hasText: '[KO] Please complete' }).waitFor({ timeout: 10000 });
  check(true, 'selection translated');
  await page.keyboard.press('Escape');

  // 4. Autofill
  const pill = page.locator('visable-root .pill');
  await pill.waitFor();
  const badge = await pill.locator('.badge').innerText();
  check(badge === '4', `pill offers 4 fields (email already typed, spouse excluded): ${badge}`);
  await pill.click();
  const v = async (s) => page.locator(s).inputValue();
  check((await v('#fam')) === 'Kim' && (await v('#giv')) === 'Minji', 'names filled');
  check((await v('#dob')) === '2003-04-09', 'date filled');
  check((await v('#cit')) === 'KOR', 'citizenship select matched "South Korea" -> Korea, South');
  check((await v('#em')) === 'already@typed.com', 'typed email not overwritten');
  check((await v('#sp')) === '', "spouse's name left empty");
  await page.screenshot({ path: path.join(shots, '3-autofill.png') });
  await page.waitForTimeout(400);
  check((await pill.count()) === 0, 'pill disappears when nothing is left to fill');

  // 5. Dynamic content (SPA) gets buttons too
  await page.evaluate(() => {
    const l = document.createElement('label');
    l.htmlFor = 'new';
    l.textContent = 'What is your current country or territory of residence?';
    const i = document.createElement('input');
    i.id = 'new';
    document.querySelector('form').append(l, i);
  });
  await page.waitForFunction(() => document.querySelectorAll('[data-visable="help"]').length === 8, null, { timeout: 5000 });
  check(true, 'new question added later gets a 💡 button');

  // 6. Master switch off -> everything removed live
  await sw.evaluate(async () => {
    const { ['visable:prefs']: p } = await chrome.storage.sync.get('visable:prefs');
    await chrome.storage.sync.set({ 'visable:prefs': { ...p, enabled: false } });
  });
  await page.waitForFunction(() => !document.querySelector('[data-visable]'), null, { timeout: 5000 });
  check(true, 'turning Visable off removes all UI immediately');

  // 7. Help off only
  await sw.evaluate(async () => {
    const { ['visable:prefs']: p } = await chrome.storage.sync.get('visable:prefs');
    await chrome.storage.sync.set({ 'visable:prefs': { ...p, enabled: true, help: false } });
  });
  await page.waitForTimeout(600);
  check((await page.locator('[data-visable="help"]').count()) === 0, 'help toggle off: no 💡 buttons');

  // 8. Popup
  const popup = await ctx.newPage();
  await popup.setViewportSize({ width: 380, height: 640 });
  await popup.goto(`chrome-extension://${extId}/popup.html`);
  await popup.waitForSelector('#language option', { state: 'attached' });
  check((await popup.locator('#language').inputValue()) === 'ko', 'popup shows saved language');
  check((await popup.locator('#help').isChecked()) === false, 'popup reflects help toggle');
  await popup.screenshot({ path: path.join(shots, '4-popup-features.png') });
  await popup.click('#tab-profile');
  check((await popup.locator('input[name="givenName"]').inputValue()) === 'Minji', 'popup loads saved profile');
  await popup.screenshot({ path: path.join(shots, '5-popup-profile.png') });
  await popup.click('#tab-settings');
  await popup.click('#test');
  await popup.locator('#status').filter({ hasText: 'Working' }).waitFor({ timeout: 10000 });
  check(true, `popup Test works: ${await popup.locator('#status').innerText()}`);
  await popup.screenshot({ path: path.join(shots, '6-popup-settings.png') });

  // Toggle help back on from the popup -> page updates live
  await popup.click('#tab-features');
  await popup.locator('label:has(#help)').click();
  await page.waitForSelector('[data-visable="help"]', { timeout: 5000 });
  check(true, 'turning help on in the popup updates the open IRCC page');

  // Privacy: profile never sent to the AI
  const calls = await (await fetch('http://localhost:8787/_calls')).json();
  check(!calls.some((c) => c.includes('Minji') || c.includes('Kim')), `no personal data in ${calls.length} AI prompts`);

  await ctx.close();
  stopProxy();
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
