/**
 * End-of-match + rematch + leave-to-menu browser test.
 * Requires the server to be started with a short active match:
 *   LOOPHUNT_MATCH_MS=30000 npx tsx server/index.ts
 */
import { mkdirSync } from 'node:fs';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';

const BASE = process.env.LOOPHUNT_URL ?? 'http://localhost:5173';
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'test-artifacts';

interface Session {
  page: Page;
  context: BrowserContext;
  errors: string[];
}

async function makeSession(browser: Browser, name: string, color: string): Promise<Session> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.setDefaultTimeout(90_000);
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text());
      console.error(name, 'console error:', m.text());
    }
  });
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(name, 'pageerror:', e);
  });
  await page.addInitScript(
    ([n, c]) => {
      const raw = localStorage.getItem('loophunt.settings.v2');
      const base = raw ? JSON.parse(raw) : {};
      localStorage.setItem(
        'loophunt.settings.v2',
        JSON.stringify({ ...base, name: n, color: c, quality: 'low', showFps: true }),
      );
    },
    [name, color] as const,
  );
  return { page, context, errors };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: [ '--no-sandbox', '--disable-gpu-sandbox'],
  });
  const A = await makeSession(browser, 'NOVA', '#37f0ff');
  const B = await makeSession(browser, 'ECHO', '#ff5bd5');
  await Promise.all([A.page.goto(BASE, { waitUntil: 'networkidle' }), B.page.goto(BASE, { waitUntil: 'networkidle' })]);
  await A.page.waitForSelector('#btn-play', { state: 'visible' });
  await A.page.waitForSelector('#boot-screen.gone', { timeout: 40_000 });
  await A.page.click('#btn-create');
  await A.page.waitForSelector('#screen-lobby:not(.hidden)');
  const code = (await A.page.locator('#lobby-code').textContent())!.trim();
  await A.page.click('#lobby-modes [data-mode="classic"]');
  await A.page.waitForFunction(() => document.querySelector('#lobby-mode-label')?.textContent === 'CLASSIC DEATHMATCH');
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
      const btn = document.querySelector('#lobby-start') as HTMLButtonElement | null;
      return !!btn && !btn.disabled;
    },
    undefined,
    { timeout: 15_000 },
  );
  await A.page.click('#lobby-start');
  console.log('Match launched; waiting for final results (~43s)…');
  await A.page.waitForFunction(
    () => {
      const s = (window as unknown as { __LOOPHUNT__?: { getState: () => { mode: string; phase: string } } })
        .__LOOPHUNT__?.getState();
      return s?.mode === 'results';
    },
    undefined,
    { timeout: 120_000 },
  );
  await A.page.waitForSelector('#results-overlay:not(.hidden)', { timeout: 15_000 });
  await sleep(700);
  await A.page.screenshot({ path: `${OUT}/20-results.png` });
  const resultsText = await A.page.locator('#results-overlay').innerText();
  console.log('  results overlay shown');
  if (!resultsText.includes('TEMPORAL CHAMPION')) throw new Error('winner banner missing');
  if (!resultsText.includes('NOVA') || !resultsText.includes('ECHO')) throw new Error('results table missing pilots');

  const hostRematchVisible = await A.page.locator('#results-rematch').isVisible();
  const guestRematchVisible = await B.page.locator('#results-rematch').isVisible();
  console.log('  rematch button host/guest:', hostRematchVisible, guestRematchVisible);
  if (!hostRematchVisible || guestRematchVisible) throw new Error('rematch visibility is not host-only');

  await A.page.click('#results-rematch');
  await A.page.waitForFunction(
    () => {
      const s = (window as unknown as { __LOOPHUNT__?: { getState: () => { mode: string; phase: string } } })
        .__LOOPHUNT__?.getState();
      return s?.mode === 'game' && (s.phase === 'countdown' || s.phase === 'warmup' || s.phase === 'active');
    },
    undefined,
    { timeout: 30_000 },
  );
  await A.page.screenshot({ path: `${OUT}/21-rematch.png` });
  console.log('  rematch started');

  // Pause and leave to the menu (HUD buttons).
  await A.page.evaluate(() => {
    const api = (window as unknown as { __LOOPHUNT__: { pause: () => void } }).__LOOPHUNT__;
    api.pause();
  });
  await sleep(400);
  await A.page.waitForSelector('#pause-overlay:not(.hidden)');
  await A.page.click('#pause-leave');
  await A.page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 20_000 });
  await A.page.waitForFunction(
    () => {
      const s = (window as unknown as { __LOOPHUNT__?: { getState: () => { mode: string } } }).__LOOPHUNT__?.getState();
      return s?.mode === 'menu';
    },
    undefined,
    { timeout: 15_000 },
  );
  console.log('  left match to menu');
  await A.page.screenshot({ path: `${OUT}/22-back-to-menu.png` });

  const totalErrors = A.errors.length + B.errors.length;
  console.log(`Console errors: ${totalErrors}`);
  for (const e of [...A.errors, ...B.errors]) console.log(' ✖', e);
  await A.context.close();
  await B.context.close();
  await browser.close();
  if (totalErrors > 0) {
    console.log('RESULTS TEST FAILED (console errors)');
    process.exit(1);
  }
  console.log('RESULTS TEST PASS');
}

main().catch((err) => {
  console.error('RESULTS TEST FAIL:', err);
  process.exit(1);
});
