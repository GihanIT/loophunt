/** Front-end screen + settings persistence + invitation link QA. */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'test-artifacts';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(45_000);
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') { errors.push(m.text()); console.error(m.text()); } });
  page.on('pageerror', (e) => { errors.push(e.message); console.error(e); });
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('lh-menu-test-cleared')) {
      localStorage.removeItem('loophunt.settings.v2');
      sessionStorage.setItem('lh-menu-test-cleared', '1');
    }
  });
  await page.goto('http://localhost:5173', { waitUntil: 'networkidle' });
  await page.waitForSelector('#btn-play', { state: 'visible' });
  await page.waitForSelector('#boot-screen.gone', { timeout: 45_000 });
  await sleep(500);

  await page.click('.menu-nav [data-nav="loadout"]');
  await page.waitForSelector('#screen-loadout:not(.hidden)');
  await sleep(400);
  await page.screenshot({ path: `${OUT}/70-loadout.png` });
  await page.fill('#loadout-name', 'VECTOR');
  await page.locator('#color-swatches .color-swatch').nth(4).click();
  await page.locator('#weapon-cards .weapon-card').nth(2).click();
  await sleep(300);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('loophunt.settings.v2') || '{}'));
  if (stored.name !== 'VECTOR') throw new Error('callsign not persisted');
  if (stored.loadout !== 'shotgun') throw new Error('loadout not persisted');
  console.log('  profile persisted:', stored.name, stored.color, stored.loadout);
  await page.screenshot({ path: `${OUT}/70b-loadout-selected.png` });
  await page.click('#screen-loadout [data-nav="menu"]');
  await page.waitForSelector('#screen-menu:not(.hidden)');

  await page.click('.menu-nav [data-nav="maps"]');
  await page.waitForSelector('#screen-maps:not(.hidden)');
  await sleep(400);
  await page.screenshot({ path: `${OUT}/71-maps.png`, fullPage: true });
  await page.click('#screen-maps [data-nav="menu"]');

  await page.click('.menu-nav [data-nav="howto"]');
  await page.waitForSelector('#screen-howto:not(.hidden)');
  await sleep(400);
  await page.screenshot({ path: `${OUT}/72-howto.png` });
  await page.click('#screen-howto [data-nav="menu"]');

  await page.click('.menu-nav [data-nav="settings"]');
  await page.waitForSelector('#settings-modal:not(.hidden)');
  await sleep(400);
  await page.screenshot({ path: `${OUT}/73-settings.png` });
  const slider = page.locator('#settings-body input[type="range"]').first();
  await slider.evaluate((el: HTMLInputElement) => {
    el.value = '3.4';
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await page.locator('#settings-body select').selectOption('high');
  await sleep(300);
  const stored2 = await page.evaluate(() => JSON.parse(localStorage.getItem('loophunt.settings.v2') || '{}'));
  console.log('  settings persisted:', stored2.sensitivity, stored2.quality);
  if (Number(stored2.sensitivity) !== 3.4) throw new Error('sensitivity not persisted');
  if (stored2.quality !== 'high') throw new Error('quality not persisted');
  await page.click('#settings-done');
  await page.waitForSelector('#settings-modal', { state: 'hidden' });

  // Join modal + server error path.
  await page.click('#btn-join');
  await page.waitForSelector('#join-modal:not(.hidden)');
  await page.fill('#join-code', 'ZZZZZ');
  await page.click('#join-confirm');
  await page.waitForFunction(() => {
    const el = document.querySelector('#join-error');
    return !!el && (el.textContent || '').length > 0;
  }, undefined, { timeout: 15_000 });
  await sleep(300);
  await page.screenshot({ path: `${OUT}/74-join-error.png` });
  const errText = await page.locator('#join-error').innerText();
  console.log('  join error:', errText);
  await page.click('#join-cancel');

  // Reload: profile/settings survive.
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('#boot-screen.gone', { timeout: 45_000 });
  const chip = await page.locator('#screen-menu .profile-name').innerText();
  console.log('  profile after reload:', chip);
  if (!chip.includes('VECTOR')) throw new Error('callsign lost after reload');

  // Invitation URL banner.
  await page.goto('http://localhost:5173/?room=ABCDE', { waitUntil: 'networkidle' });
  await page.waitForSelector('#boot-screen.gone', { timeout: 45_000 });
  await page.waitForSelector('#invite-banner:not(.hidden)', { timeout: 8000 });
  await sleep(300);
  await page.screenshot({ path: `${OUT}/75-invite.png` });
  console.log('  invitation banner shown');

  console.log('Console errors:', errors.length);
  for (const e of errors) console.log(' ✖', e);
  await context.close();
  await browser.close();
  if (errors.length > 0) process.exit(1);
  console.log('MENU TEST PASS');
}
main().catch((e) => { console.error('MENU TEST FAIL:', e); process.exit(1); });
