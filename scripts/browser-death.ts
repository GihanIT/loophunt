/**
 * Elimination → respawn → reconstruction HUD flow using a real server and the
 * env-gated QA elimination hook (LOOPHUNT_TEST_HOOKS=1).
 */
import { mkdirSync } from 'node:fs';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';

const BASE = 'http://localhost:5173';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'test-artifacts';

interface Session { page: Page; context: BrowserContext; errors: string[] }
async function session(browser: Browser, name: string, color: string): Promise<Session> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text());
      console.error(name, m.text());
    }
  });
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(name, e);
  });
  await page.addInitScript(
    ([n, c]) => {
      const raw = localStorage.getItem('loophunt.settings.v2');
      const base = raw ? JSON.parse(raw) : {};
      localStorage.setItem('loophunt.settings.v2', JSON.stringify({ ...base, name: n, color: c, quality: 'low', showFps: true }));
    },
    [name, color] as const,
  );
  return { page, context, errors };
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const A = await session(browser, 'HUNTER', '#37f0ff');
  const B = await session(browser, 'PREY', '#ff5bd5');
  await Promise.all([A.page.goto(BASE, { waitUntil: 'networkidle' }), B.page.goto(BASE, { waitUntil: 'networkidle' })]);
  await A.page.waitForSelector('#btn-play', { state: 'visible' });
  await A.page.waitForSelector('#boot-screen.gone', { timeout: 45_000 });
  await A.page.click('#btn-create');
  await A.page.waitForSelector('#screen-lobby:not(.hidden)');
  const code = (await A.page.locator('#lobby-code').textContent())!.trim();
  await A.page.locator('#lobby-maps .map-pick').nth(1).click();
  await sleep(250);
  await B.page.click('#btn-join');
  await B.page.fill('#join-code', code);
  await B.page.click('#join-confirm');
  await B.page.waitForSelector('#screen-lobby:not(.hidden)');
  await A.page.waitForFunction(() => document.querySelector('#lobby-count')?.textContent === '2/10', undefined, { timeout: 20_000 });
  await B.page.click('#lobby-ready');
  await A.page.waitForFunction(() => {
    const b = document.querySelector('#lobby-start') as HTMLButtonElement | null;
    return !!b && !b.disabled;
  }, undefined, { timeout: 20_000 });
  await A.page.click('#lobby-start');
  await A.page.waitForFunction(() => !document.querySelector('#hud-root')?.classList.contains('hidden'), undefined, { timeout: 30_000 });
  await B.page.waitForFunction(() => !document.querySelector('#hud-root')?.classList.contains('hidden'), undefined, { timeout: 30_000 });
  await sleep(500);
  await A.page.mouse.click(640, 360);
  await B.page.mouse.click(640, 360);
  await A.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().aiming, undefined, { timeout: 10_000 });
  await B.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().aiming, undefined, { timeout: 10_000 });
  await A.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().phase === 'active', undefined, { timeout: 30_000 });
  await sleep(1500);

  const bId = await B.page.evaluate(() => (window as any).__LOOPHUNT__.getState().myId as string);
  const aState = await A.page.evaluate(() => (window as any).__LOOPHUNT__.getState());
  console.log('  hunter:', aState.self.health, 'prey id', bId);

  await A.page.evaluate((id) => (window as any).__LOOPHUNT__.debugKill(id), bId);
  await B.page.waitForSelector('#death-overlay:not(.hidden)', { timeout: 5000 });
  await sleep(400);
  await B.page.screenshot({ path: `${OUT}/50-death.png` });
  const deathText = await B.page.locator('#death-overlay').innerText();
  console.log('  death overlay:', JSON.stringify(deathText));
  if (!deathText.includes('GHOST DESTROYED')) throw new Error('death overlay missing');
  const bDead = await B.page.evaluate(() => (window as any).__LOOPHUNT__.getState());
  if (bDead.self?.status !== 2) throw new Error('client self not in DEAD status');

  console.log('Waiting for respawn + recon…');
  await B.page.waitForFunction(() => {
    const s = (window as any).__LOOPHUNT__.getState();
    return s.self?.status === 1 && document.querySelector('#death-overlay')?.classList.contains('hidden');
  }, undefined, { timeout: 8000 });
  await sleep(500);
  await B.page.screenshot({ path: `${OUT}/51-reconstruction.png` });
  const reconVisible = await B.page.locator('#recon-banner').evaluate((el) => el.classList.contains('show'));
  if (!reconVisible) throw new Error('reconstruction banner not visible');

  await B.page.waitForFunction(() => {
    const s = (window as any).__LOOPHUNT__.getState();
    return s.self?.status === 0 && (s.selfTuple?.[9] ?? 0) > 0;
  }, undefined, { timeout: 18_000 });
  await sleep(900);
  await B.page.screenshot({ path: `${OUT}/52-respawned.png` });
  const bFinal = await B.page.evaluate(() => (window as any).__LOOPHUNT__.getState());
  const aFinal = await A.page.evaluate(() => (window as any).__LOOPHUNT__.getState());
  console.log('  final prey:', { health: bFinal.self?.health, status: bFinal.self?.status, deaths: bFinal.self?.deaths });
  console.log('  final hunter:', { kills: aFinal.self?.kills, score: aFinal.self?.score });
  if (bFinal.self?.health !== 100) throw new Error('respawn did not restore health');
  if (bFinal.self?.deaths !== 1) throw new Error('death not recorded');
  if (aFinal.self?.kills !== 1 || aFinal.self?.score !== 0) throw new Error('kill credit/objective scoring incorrect');

  const errs = A.errors.length + B.errors.length;
  console.log('Console errors:', errs);
  for (const e of [...A.errors, ...B.errors]) console.log(' ✖', e);
  await A.context.close();
  await B.context.close();
  await browser.close();
  if (errs > 0) process.exit(1);
  console.log('DEATH/RECON TEST PASS');
}

main().catch((e) => {
  console.error('DEATH/RECON TEST FAIL:', e);
  process.exit(1);
});
