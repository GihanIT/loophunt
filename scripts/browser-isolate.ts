import { mkdirSync } from 'node:fs';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';

const BASE = 'http://localhost:5173';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'test-artifacts';

async function session(browser: Browser, name: string, color: string): Promise<{ page: Page; context: BrowserContext }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.setDefaultTimeout(90_000);
  await page.addInitScript(
    ([n, c]) => {
      const raw = localStorage.getItem('loophunt.settings.v2');
      const base = raw ? JSON.parse(raw) : {};
      localStorage.setItem('loophunt.settings.v2', JSON.stringify({ ...base, name: n, color: c, quality: 'medium', showFps: true }));
    },
    [name, color] as const,
  );
  return { page, context };
}

const API = `window.__LOOPHUNT__`;

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox','--disable-gpu-sandbox'] });
  const A = await session(browser, 'ISO-A', '#37f0ff');
  const B = await session(browser, 'ISO-B', '#ff5bd5');
  await Promise.all([A.page.goto(BASE, { waitUntil: 'networkidle' }), B.page.goto(BASE, { waitUntil: 'networkidle' })]);
  await A.page.waitForSelector('#btn-play', { state: 'visible' });
  await A.page.waitForSelector('#boot-screen.gone', { timeout: 60_000 });
  await A.page.click('#btn-create');
  await A.page.waitForSelector('#screen-lobby:not(.hidden)');
  const code = (await A.page.locator('#lobby-code').textContent())!.trim();
  // Orbital is index 1.
  await A.page.locator('#lobby-maps .map-pick').nth(1).click();
  await A.page.waitForTimeout(300);
  await B.page.click('#btn-join');
  await B.page.fill('#join-code', code);
  await B.page.click('#join-confirm');
  await B.page.waitForSelector('#screen-lobby:not(.hidden)');
  await A.page.waitForFunction(() => document.querySelector('#lobby-count')?.textContent === '2/10', undefined, { timeout: 20_000 });
  await B.page.click('#lobby-ready');
  await A.page.waitForFunction(() => { const b = document.querySelector('#lobby-start') as HTMLButtonElement | null; return !!b && !b.disabled; }, undefined, { timeout: 20_000 });
  await A.page.click('#lobby-start');
  await A.page.waitForFunction(() => !document.querySelector('#hud-root')?.classList.contains('hidden'), undefined, { timeout: 40_000 });
  await A.page.waitForTimeout(600);
  await A.page.mouse.click(640, 360);
  await A.page.waitForTimeout(2500);
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.setZoom((window as any).__LOOPHUNT__.getState().player.yaw, -0.05));
  await A.page.waitForTimeout(400);

  const snap = async (name: string) => {
    await A.page.screenshot({ path: `${OUT}/iso-${name}.png` });
    console.log('captured', name);
  };
  await snap('00-baseline');
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.setBloom(false));
  await A.page.waitForTimeout(300);
  await snap('01-nobloom');
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.setBloom(true));
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.setMapVisible(false));
  await A.page.waitForTimeout(300);
  await snap('02-nomap');
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.setMapVisible(true));
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.setGhostsVisible(false));
  await A.page.waitForTimeout(300);
  await snap('03-noghosts');
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.setGhostsVisible(true));
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.setAvatarsVisible(false));
  await A.page.waitForTimeout(300);
  await snap('04-noavatars');
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.setAvatarsVisible(true));
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.setWeaponVisible(false));
  await A.page.waitForTimeout(300);
  await snap('05-noweapon');
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.setWeaponVisible(true));
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.settings.set('quality', 'low'));
  await A.page.waitForTimeout(1200);
  await snap('06-low');
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.settings.set('quality', 'medium'));
  await A.page.waitForTimeout(1200);
  await snap('07-medium');
  void API;
  await A.context.close();
  await B.context.close();
  await browser.close();
  console.log('ISOLATE DONE');
}
main().catch((e) => { console.error(e); process.exit(1); });
