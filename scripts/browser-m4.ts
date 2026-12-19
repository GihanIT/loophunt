/**
 * M4 client room-close check: when the logical host leaves, remaining pilots
 * are returned to the menu with a clear notice while their connection stays up.
 * Requires `npm run dev`.
 */
import { chromium, type Browser } from 'playwright';

const BASE = 'http://localhost:5173';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let browserRef: Browser | null = null;

async function main(): Promise<void> {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  browserRef = browser;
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

  for (const [page, name] of [
    [A, 'M4-A'],
    [B, 'M4-B'],
  ] as const) {
    await page.addInitScript((playerName) => {
      const base = JSON.parse(localStorage.getItem('loophunt.settings.v2') || '{}');
      localStorage.setItem(
        'loophunt.settings.v2',
        JSON.stringify({ ...base, name: playerName, color: '#37f0ff', quality: 'low' }),
      );
    }, name);
  }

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

  // Host leaves the lobby: the room must close, not migrate.
  await A.click('#lobby-back');
  await B.waitForSelector('#screen-menu:not(.hidden)', { timeout: 10_000 });
  await sleep(250);
  const toast = (await B.locator('#global-toast').textContent())?.trim() ?? '';
  if (!/ROOM CLOSED/.test(toast)) throw new Error(`missing room-closed notice: ${toast}`);
  const state = await B.evaluate(() => (window as any).__LOOPHUNT__.getState());
  if (state.mode !== 'menu') throw new Error(`remaining pilot still in ${state.mode}`);
  if (state.roomCode !== '') throw new Error(`room code not cleared: ${state.roomCode}`);
  if (!state.connected) throw new Error('remaining pilot lost the server connection');
  console.log(`  remaining pilot returned to menu: "${toast}"`);

  // The detached pilot can immediately create a fresh room.
  await B.click('#btn-create');
  await B.waitForSelector('#screen-lobby:not(.hidden)', { timeout: 10_000 });
  const newCode = (await B.locator('#lobby-code').textContent())!.trim();
  if (!newCode || newCode === code) throw new Error('fresh room did not open after close');
  console.log(`  fresh room opened after close: ${newCode}`);

  // Host leaving an active match also closes the room and returns the guest.
  await A.click('#btn-join');
  await A.fill('#join-code', newCode);
  await A.click('#join-confirm');
  await A.waitForSelector('#screen-lobby:not(.hidden)', { timeout: 10_000 });
  await A.click('#lobby-ready');
  await B.waitForFunction(
    () => {
      const b = document.querySelector('#lobby-start') as HTMLButtonElement | null;
      return !!b && !b.disabled;
    },
    undefined,
    { timeout: 20_000 },
  );
  await B.click('#lobby-start');
  for (const page of [A, B]) {
    await page.waitForFunction(() => !document.querySelector('#hud-root')?.classList.contains('hidden'), undefined, {
      timeout: 40_000,
    });
  }
  await B.waitForFunction(() => (window as any).__LOOPHUNT__.getState().phase === 'active', undefined, {
    timeout: 30_000,
  });
  await B.evaluate(() => (window as any).__LOOPHUNT__.pause());
  await B.click('#pause-leave');
  await A.waitForSelector('#screen-menu:not(.hidden)', { timeout: 10_000 });
  const gameToast = (await A.locator('#global-toast').textContent())?.trim() ?? '';
  if (!/ROOM CLOSED/.test(gameToast)) throw new Error(`missing in-match room-closed notice: ${gameToast}`);
  const gameState = await A.evaluate(() => (window as any).__LOOPHUNT__.getState());
  if (gameState.connected !== true) throw new Error('guest connection dropped with the room');
  console.log(`  in-match host leave returned the guest to menu: "${gameToast}"`);

  if (errors.length > 0) throw new Error(`console errors: ${errors.join(' | ')}`);
  await contextA.close();
  await contextB.close();
  await browser.close();
  console.log('M4 ROOM CLOSE PASS');
}

main().catch(async (error) => {
  console.error(error);
  await browserRef?.close().catch(() => undefined);
  process.exit(1);
});
