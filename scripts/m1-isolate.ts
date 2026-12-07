/**
 * M1 isolation probe: measures 1080p Low frame pacing with scene elements
 * toggled one at a time. Used to find the dominant cost before optimizing.
 * Requires `npm run dev`.
 */
import { mkdirSync } from 'node:fs';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';

const BASE = 'http://localhost:5173';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'test-artifacts';

async function session(browser: Browser, name: string, color: string): Promise<{ page: Page; context: BrowserContext }> {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  page.setDefaultTimeout(90_000);
  await page.addInitScript(
    ([n, c]) => {
      const raw = localStorage.getItem('loophunt.settings.v2');
      const base = raw ? JSON.parse(raw) : {};
      localStorage.setItem(
        'loophunt.settings.v2',
        JSON.stringify({ ...base, name: n, color: c, quality: 'low', autoScale: true, showFps: true }),
      );
    },
    [name, color] as const,
  );
  return { page, context };
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: ['--no-sandbox', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
  });
  const A = await session(browser, 'ISO-A', '#37f0ff');
  const B = await session(browser, 'ISO-B', '#ff5bd5');
  await Promise.all([A.page.goto(BASE, { waitUntil: 'networkidle' }), B.page.goto(BASE, { waitUntil: 'networkidle' })]);
  await A.page.waitForSelector('#btn-play', { state: 'visible' });
  await A.page.waitForSelector('#boot-screen.gone', { timeout: 60_000 });
  await A.page.click('#btn-create');
  await A.page.waitForSelector('#screen-lobby:not(.hidden)');
  const code = (await A.page.locator('#lobby-code').textContent())!.trim();
  await B.page.click('#btn-join');
  await B.page.fill('#join-code', code);
  await B.page.click('#join-confirm');
  await B.page.waitForSelector('#screen-lobby:not(.hidden)');
  await A.page.waitForFunction(() => document.querySelector('#lobby-count')?.textContent === '2/10', undefined, {
    timeout: 20_000,
  });
  await B.page.click('#lobby-ready');
  await A.page.waitForFunction(
    () => {
      const b = document.querySelector('#lobby-start') as HTMLButtonElement | null;
      return !!b && !b.disabled;
    },
    undefined,
    { timeout: 20_000 },
  );
  await A.page.click('#lobby-start');
  await A.page.waitForFunction(() => !document.querySelector('#hud-root')?.classList.contains('hidden'), undefined, {
    timeout: 40_000,
  });
  await A.page.mouse.click(960, 540);
  await A.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().phase === 'active', undefined, {
    timeout: 30_000,
  });
  await A.page.waitForTimeout(1200);

  const measure = async (label: string): Promise<void> => {
    await A.page.waitForTimeout(2200);
    const info = await A.page.evaluate(() => (window as any).__LOOPHUNT__.getRenderInfo());
    const f = info.frame;
    console.log(
      `${label.padEnd(22)} fps ${info.fps.toString().padStart(3)} avg ${f.avgFps.toFixed(1)} | ` +
        `p95 ${f.p95Ms.toFixed(1)} | 1% ${f.low1Fps.toFixed(1)} | ` +
        `calls ${String(info.calls).padStart(3)} | tris ${String(info.triangles).padStart(6)} | scale ${info.resolution.toFixed(2)}`,
    );
  };

  const api = (fn: string, arg?: unknown) =>
    A.page.evaluate(
      ([f, a]) => {
        const w = window as any;
        if (f === 'hud') {
          document.getElementById('hud-root')?.classList.toggle('hidden', a === false);
          return;
        }
        if (f === 'minimap') {
          document.getElementById('minimap-panel')?.classList.toggle('hidden', a === false);
          return;
        }
        (w.__LOOPHUNT__[f] as (v: unknown) => void)?.(a);
      },
      [fn, arg] as [string, unknown],
    );

  await measure('baseline');
  await api('setWeaponVisible', false);
  await measure('no weapon');
  await api('setWeaponVisible', true);
  await api('setGhostsVisible', false);
  await measure('no ghosts');
  await api('setGhostsVisible', true);
  await api('setAvatarsVisible', false);
  await measure('no live avatars');
  await api('setAvatarsVisible', true);
  await api('setMapVisible', false);
  await measure('no map');
  await api('setMapVisible', true);
  await api('minimap', false);
  await measure('no minimap');
  await api('minimap', true);
  await api('hud', false);
  await measure('no HUD');
  await api('hud', true);
  await A.page.screenshot({ path: `${OUT}/m1-isolate.png` });
  await A.context.close();
  await B.context.close();
  await browser.close();
  console.log('M1 ISOLATE DONE');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
