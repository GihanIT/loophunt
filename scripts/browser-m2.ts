/**
 * M2 map-set browser check: every arena loads, labels correctly, draws its
 * minimap/tactical map and runs a real two-client match with no console errors.
 * Requires `npm run dev`.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { MAP_LIST } from '../src/shared/maps';

const BASE = 'http://localhost:5173';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'test-artifacts';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });

  for (const [index, map] of MAP_LIST.entries()) {
    const contextA = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const contextB = await browser.newContext({ viewport: { width: 1280, height: 720 } });
    const A = await contextA.newPage();
    const B = await contextB.newPage();
    for (const page of [A, B]) page.setDefaultTimeout(60_000);
    const errors: string[] = [];
    A.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    A.on('pageerror', (e) => errors.push(e.message));
    B.on('pageerror', (e) => errors.push(e.message));

    await A.addInitScript(() => {
      const base = JSON.parse(localStorage.getItem('loophunt.settings.v2') || '{}');
      localStorage.setItem(
        'loophunt.settings.v2',
        JSON.stringify({ ...base, name: 'M2-A', color: '#37f0ff', quality: 'medium', showFps: true }),
      );
    });
    await B.addInitScript(() => {
      const base = JSON.parse(localStorage.getItem('loophunt.settings.v2') || '{}');
      localStorage.setItem(
        'loophunt.settings.v2',
        JSON.stringify({ ...base, name: 'M2-B', color: '#ff5bd5', quality: 'low' }),
      );
    });

    await Promise.all([A.goto(BASE, { waitUntil: 'networkidle' }), B.goto(BASE, { waitUntil: 'networkidle' })]);
    await A.waitForSelector('#btn-play', { state: 'visible' });
    await A.waitForSelector('#boot-screen.gone', { timeout: 45_000 });
    await A.click('#btn-create');
    await A.waitForSelector('#screen-lobby:not(.hidden)');
    if (index > 0) {
      await A.locator('#lobby-maps .map-pick').nth(index).click();
      await sleep(300);
    }
    const code = (await A.locator('#lobby-code').textContent())!.trim();
    await B.click('#btn-join');
    await B.fill('#join-code', code);
    await B.click('#join-confirm');
    await B.waitForSelector('#screen-lobby:not(.hidden)');
    await A.waitForFunction(() => document.querySelector('#lobby-count')?.textContent === '2/10', undefined, {
      timeout: 20_000,
    });
    await B.click('#lobby-ready');
    await A.waitForFunction(
      () => {
        const b = document.querySelector('#lobby-start') as HTMLButtonElement | null;
        return !!b && !b.disabled;
      },
      undefined,
      { timeout: 20_000 },
    );
    await A.click('#lobby-start');
    await A.waitForFunction(() => !document.querySelector('#hud-root')?.classList.contains('hidden'), undefined, {
      timeout: 40_000,
    });
    await A.mouse.click(640, 360);
    await A.waitForFunction(() => (window as any).__LOOPHUNT__.getState().phase === 'active', undefined, {
      timeout: 30_000,
    });
    await sleep(900);

    const state = await A.evaluate(() => (window as any).__LOOPHUNT__.getState());
    if (state.mapId !== map.id) throw new Error(`${map.id}: loaded ${state.mapId}`);
    const label = (await A.locator('#hud-map').textContent())?.trim();
    if (label !== map.name) throw new Error(`${map.id}: HUD label ${label}`);

    if (await A.locator('#minimap-panel').evaluate((el) => el.classList.contains('hidden'))) {
      throw new Error(`${map.id}: minimap hidden`);
    }
    const pixels = await A.locator('#minimap-canvas').evaluate((el) => (el as HTMLCanvasElement).toDataURL().length);
    if (pixels < 2000) throw new Error(`${map.id}: minimap canvas not drawn`);
    const level = (await A.locator('#minimap-level').textContent())?.trim();
    if (!level) throw new Error(`${map.id}: minimap level empty`);

    await A.keyboard.press('m');
    await sleep(250);
    if (await A.locator('#bigmap-overlay').evaluate((el) => el.classList.contains('hidden'))) {
      throw new Error(`${map.id}: tactical map did not open`);
    }
    await A.screenshot({ path: `${OUT}/80-m2-${map.id}.png` });
    await A.keyboard.press('m');
    await sleep(150);
    if (!(await A.locator('#bigmap-overlay').evaluate((el) => el.classList.contains('hidden')))) {
      throw new Error(`${map.id}: tactical map did not close`);
    }

    const audit = await A.evaluate(() => (window as any).__LOOPHUNT__.getVisualAudit());
    if (audit.avatars.some((a: { ownerLabel: boolean }) => a.ownerLabel)) {
      throw new Error(`${map.id}: live avatar exposes a nameplate`);
    }
    if (errors.length > 0) throw new Error(`${map.id}: console errors: ${errors.join(' | ')}`);
    console.log(`  ${map.id}: OK level=${level} mapPixels=${pixels} scoreboard=${state.players?.length ?? 0} players`);
    await contextA.close();
    await contextB.close();
  }

  await browser.close();
  console.log(`M2 MAP PASS (${MAP_LIST.length} maps)`);
}

main().catch((error) => {
  console.error('M2 FAIL', error);
  process.exit(1);
});
