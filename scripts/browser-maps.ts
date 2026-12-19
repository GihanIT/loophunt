/**
 * Capture each playable arena from a real two-client match.
 * Run: npx tsx scripts/browser-maps.ts
 */
import { mkdirSync } from 'node:fs';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';

const BASE = process.env.LOOPHUNT_URL ?? 'http://localhost:5173';
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'test-artifacts';

async function session(browser: Browser, name: string, color: string): Promise<{ page: Page; context: BrowserContext }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  await page.addInitScript(
    ([n, c]) => {
      const raw = localStorage.getItem('loophunt.settings.v2');
      const base = raw ? JSON.parse(raw) : {};
      localStorage.setItem(
        'loophunt.settings.v2',
        JSON.stringify({ ...base, name: n, color: c, quality: 'medium', showFps: true }),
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
    args: ['--no-sandbox'],
  });
  const maps = [
    'neon-foundry',
    'orbital-rift',
    'cryo-vault',
    'neon-bazaar',
    'hades-deep',
    'xeno-archive',
    'iron-requiem',
  ];
  for (let idx = 0; idx < maps.length; idx++) {
    const id = maps[idx];
    console.log(`Capturing ${id}…`);
    const A = await session(browser, 'ATLAS', '#37f0ff');
    const B = await session(browser, 'VEGA', '#ff5bd5');
    await Promise.all([A.page.goto(BASE, { waitUntil: 'networkidle' }), B.page.goto(BASE, { waitUntil: 'networkidle' })]);
    await A.page.waitForSelector('#btn-play', { state: 'visible' });
    await A.page.waitForSelector('#boot-screen.gone', { timeout: 45_000 });
    await A.page.click('#btn-create');
    await A.page.waitForSelector('#screen-lobby:not(.hidden)');
    const code = (await A.page.locator('#lobby-code').textContent())!.trim();
    if (idx > 0) {
      await A.page.locator('#lobby-maps .map-pick').nth(idx).click();
      await A.page.waitForTimeout(300);
    }
    await B.page.click('#btn-join');
    await B.page.fill('#join-code', code);
    await B.page.click('#join-confirm');
    await B.page.waitForSelector('#screen-lobby:not(.hidden)');
    await A.page.waitForFunction(() => document.querySelector('#lobby-count')?.textContent === '2/10', undefined, {
      timeout: 15_000,
    });
    await B.page.click('#lobby-ready');
    await A.page.waitForFunction(
      () => {
        const b = document.querySelector('#lobby-start') as HTMLButtonElement | null;
        return !!b && !b.disabled;
      },
      undefined,
      { timeout: 15_000 },
    );
    await A.page.click('#lobby-start');
    await A.page.waitForFunction(() => !document.querySelector('#hud-root')?.classList.contains('hidden'), undefined, {
      timeout: 30_000,
    });
    await A.page.waitForTimeout(800);
    await A.page.mouse.click(640, 360);
    await A.page.waitForTimeout(2500);
    // Look slightly towards the arena centre and capture.
    await A.page.evaluate(() => {
      const api = (window as unknown as {
        __LOOPHUNT__: { getState: () => { player: { yaw: number } }; setZoom: (yaw: number, pitch: number) => void };
      }).__LOOPHUNT__;
      const s = api.getState();
      api.setZoom(s.player.yaw, -0.06);
    });
    await A.page.waitForTimeout(500);
    await A.page.screenshot({ path: `${OUT}/30-${id}.png` });
    const state = await A.page.evaluate(() => {
      const api = (window as unknown as { __LOOPHUNT__: { getState: () => { mapId: string; phase: string; fps: number } } })
        .__LOOPHUNT__;
      return api.getState();
    });
    console.log(`  ${id} captured: ${state.phase} ${state.fps} fps`);
    await A.context.close();
    await B.context.close();
  }
  await browser.close();
  console.log('MAP CAPTURE PASS');
}

main().catch((err) => {
  console.error('MAP CAPTURE FAIL:', err);
  process.exit(1);
});
