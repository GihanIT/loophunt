/**
 * M1 vertical-slice browser check: Foundry Zero, minimap, tactical map and the
 * shared live/echo armored pilot. Requires `npm run dev`.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = 'http://localhost:5173';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'test-artifacts';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const contextA = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const contextB = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const A = await contextA.newPage();
  const B = await contextB.newPage();
  for (const page of [A, B]) page.setDefaultTimeout(60_000);
  const errors: string[] = [];
  A.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  A.on('pageerror', (e) => errors.push(e.message));

  await A.addInitScript(() => {
    const base = JSON.parse(localStorage.getItem('loophunt.settings.v2') || '{}');
    localStorage.setItem(
      'loophunt.settings.v2',
      JSON.stringify({ ...base, name: 'M1-A', color: '#37f0ff', quality: 'medium', showFps: true }),
    );
  });
  await B.addInitScript(() => {
    const base = JSON.parse(localStorage.getItem('loophunt.settings.v2') || '{}');
    localStorage.setItem(
      'loophunt.settings.v2',
      JSON.stringify({ ...base, name: 'M1-B', color: '#ff5bd5', quality: 'low' }),
    );
  });

  await Promise.all([A.goto(BASE, { waitUntil: 'networkidle' }), B.goto(BASE, { waitUntil: 'networkidle' })]);
  await A.waitForSelector('#btn-play', { state: 'visible' });
  await A.waitForSelector('#boot-screen.gone', { timeout: 45_000 });
  await A.click('#btn-create');
  await A.waitForSelector('#screen-lobby:not(.hidden)');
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
  await A.mouse.click(683, 384);
  await A.waitForFunction(() => (window as any).__LOOPHUNT__.getState().phase === 'active', undefined, {
    timeout: 30_000,
  });
  await sleep(1200);

  const state = await A.evaluate(() => (window as any).__LOOPHUNT__.getState());
  if (state.mapId !== 'neon-foundry') throw new Error(`unexpected map ${state.mapId}`);
  const mapLabel = (await A.locator('#hud-map').textContent())?.trim();
  if (mapLabel !== 'FOUNDRY ZERO') throw new Error(`unexpected map label ${mapLabel}`);

  if (await A.locator('#minimap-panel').evaluate((el) => el.classList.contains('hidden'))) {
    throw new Error('minimap panel is hidden');
  }
  const minimapData = await A.locator('#minimap-canvas').evaluate((el) => (el as HTMLCanvasElement).toDataURL().length);
  if (minimapData < 2000) throw new Error('minimap canvas does not appear to be drawn');

  const level = (await A.locator('#minimap-level').textContent())?.trim();
  if (!level) throw new Error('minimap level label is empty');
  await A.screenshot({ path: `${OUT}/90-m1-foundry.png` });

  await A.keyboard.press('m');
  await sleep(250);
  if (await A.locator('#bigmap-overlay').evaluate((el) => el.classList.contains('hidden'))) {
    throw new Error('tactical map did not open on M');
  }
  await A.screenshot({ path: `${OUT}/91-m1-tactical-map.png` });
  await A.keyboard.press('m');
  await sleep(200);
  if (!(await A.locator('#bigmap-overlay').evaluate((el) => el.classList.contains('hidden')))) {
    throw new Error('tactical map did not close on M');
  }

  const audit = await A.evaluate(() => (window as any).__LOOPHUNT__.getVisualAudit());
  const enemy = audit.ghosts.find((g: { self: boolean }) => !g.self);
  if (!enemy) throw new Error('no enemy echo for visual audit');
  if (enemy.ownerLabel || enemy.trail || enemy.ring) throw new Error('enemy echo exposes owner-only tells');
  if (audit.avatars.some((a: { ownerLabel: boolean }) => a.ownerLabel)) throw new Error('live avatar exposes a nameplate');
  if (enemy.material !== 'MeshStandardMaterial' || audit.avatars[0]?.material !== 'MeshStandardMaterial') {
    throw new Error('live/echo pilot material language mismatch');
  }

  const ghosts = await A.evaluate(() => (window as any).__LOOPHUNT__.getGhosts());
  const enemyGhost = ghosts.find((g: { self: boolean }) => !g.self);
  if (enemyGhost) {
    const inspected = await A.evaluate((id: string) => (window as any).__LOOPHUNT__.inspectGhost(id, 4.2), enemyGhost.id);
    if (inspected) {
      await sleep(350);
      await A.screenshot({ path: `${OUT}/92-m1-pilot.png` });
    }
  }

  if (errors.length > 0) throw new Error(`console errors: ${errors.join(' | ')}`);
  console.log(`M1 PASS map=${mapLabel} level=${level} minimapPixels=${minimapData}`);
  await contextA.close();
  await contextB.close();
  await browser.close();
}

main().catch((error) => {
  console.error('M1 FAIL', error);
  process.exit(1);
});
