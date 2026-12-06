/**
 * Full Anchor Sync browser flow against a short QA match server:
 *   LOOPHUNT_MATCH_MS=30000 npx tsx server/index.ts
 *
 * Two real browser clients create/join, move to and away from the active
 * Anchor through normal server-validated inputs, capture it, then reach the
 * anchor results screen. Also verifies the objective HUD and no score columns.
 */
import { mkdirSync } from 'node:fs';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';

const BASE = 'http://localhost:5173';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'test-artifacts';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Session {
  page: Page;
  context: BrowserContext;
  errors: string[];
}

async function session(browser: Browser, name: string, color: string): Promise<Session> {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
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

async function getState(page: Page): Promise<any> {
  return page.evaluate(() => (window as any).__LOOPHUNT__.getState());
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const A = await session(browser, 'ANCHOR-A', '#37f0ff');
  const B = await session(browser, 'ANCHOR-B', '#ff5bd5');
  await Promise.all([A.page.goto(BASE, { waitUntil: 'networkidle' }), B.page.goto(BASE, { waitUntil: 'networkidle' })]);
  await A.page.waitForSelector('#btn-play', { state: 'visible' });
  await A.page.waitForSelector('#boot-screen.gone', { timeout: 45_000 });
  await A.page.click('#btn-create');
  await A.page.waitForSelector('#screen-lobby:not(.hidden)');
  const code = (await A.page.locator('#lobby-code').textContent())!.trim();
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
  await A.page.mouse.click(683, 384);
  await B.page.mouse.click(683, 384);
  await A.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().phase === 'active', undefined, { timeout: 30_000 });
  await sleep(700);
  console.log('  active phase reached');

  const anchor = (await getState(A.page)).anchor;
  if (!anchor) throw new Error('anchor state missing from snapshot');
  console.log(`  anchor ${anchor.index} at (${anchor.x}, ${anchor.z})`);

  // Both clients walk to recorded positions through server-validated inputs.
  // A records inside the anchor; B records far away so it cannot contest.
  await Promise.all([
    A.page.evaluate((p) => (window as any).__LOOPHUNT__.autoWalkTo(p.x, p.y, p.z), anchor),
    B.page.evaluate((p) => (window as any).__LOOPHUNT__.autoWalkTo(p.x, p.y, p.z + 9), anchor),
  ]);
  console.log('  recording anchor alignment…');
  await sleep(10_800);
  await A.page.evaluate(() => (window as any).__LOOPHUNT__.commitLoop());
  await B.page.evaluate(() => (window as any).__LOOPHUNT__.commitLoop());
  await sleep(1200);

  const locked = await A.page.waitForFunction(() => {
    const s = (window as any).__LOOPHUNT__.getState();
    return s.self && s.self.anchorLocks >= 1;
  }, undefined, { timeout: 8000 }).then(() => true).catch(() => false);
  if (!locked) throw new Error('anchor capture did not complete in the browser flow');
  console.log('  anchor captured by A');
  await A.page.screenshot({ path: `${OUT}/60-anchor-captured.png` });

  // The short QA match ends at 30s with A leading 1-0, so results must arrive.
  await A.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().mode === 'results', undefined, {
    timeout: 25_000,
  });
  await A.page.waitForSelector('#results-overlay:not(.hidden)', { timeout: 10_000 });
  const text = await A.page.locator('#results-overlay').innerText();
  console.log('  results title:', JSON.stringify(text.split('\n').slice(0, 5)));
  if (!text.includes('STABILISED THE TIMELINE')) throw new Error('anchor results title missing');
  if (!text.includes('LOCKS')) throw new Error('anchor results table missing locks');
  if (text.includes('PTS') || text.includes('SCORE')) throw new Error('anchor results still expose points');
  await A.page.screenshot({ path: `${OUT}/61-anchor-results.png` });

  const errs = A.errors.length + B.errors.length;
  console.log('Console errors:', errs);
  for (const e of [...A.errors, ...B.errors]) console.log(' ✖', e);
  await A.context.close();
  await B.context.close();
  await browser.close();
  if (errs > 0) process.exit(1);
  console.log('ANCHOR BROWSER TEST PASS');
}

main().catch((e) => {
  console.error('ANCHOR BROWSER TEST FAIL:', e);
  process.exit(1);
});
