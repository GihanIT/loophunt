import { chromium } from 'playwright';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = 'http://localhost:3001';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function pageFor(browser: any, name: string) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60_000);
  const errors: string[] = [];
  page.on('console', (m: any) => { if (m.type() === 'error') { errors.push(m.text()); console.error(m.text()); } });
  page.on('pageerror', (e: any) => { errors.push(e.message); console.error(e); });
  await page.addInitScript(([n]: [string]) => {
    const base = JSON.parse(localStorage.getItem('loophunt.settings.v2') || '{}');
    localStorage.setItem('loophunt.settings.v2', JSON.stringify({ ...base, name: n, quality: 'low' }));
  }, [name]);
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('#btn-play', { state: 'visible' });
  await page.waitForSelector('#boot-screen.gone', { timeout: 45_000 });
  return { ctx, page, errors };
}
async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const A = await pageFor(browser, 'PROD-A');
  const B = await pageFor(browser, 'PROD-B');
  await A.page.click('#btn-play');
  await A.page.waitForSelector('#screen-lobby:not(.hidden)', { timeout: 20_000 });
  await B.page.click('#btn-play');
  await B.page.waitForSelector('#screen-lobby:not(.hidden)', { timeout: 20_000 });
  await B.page.click('#lobby-ready');
  await A.page.waitForFunction(() => {
    const b = document.querySelector('#lobby-start') as HTMLButtonElement | null;
    return !!b && !b.disabled;
  }, undefined, { timeout: 20_000 });
  await A.page.click('#lobby-start');
  await A.page.waitForFunction(() => !document.querySelector('#hud-root')?.classList.contains('hidden'), undefined, { timeout: 40_000 });
  await A.page.mouse.click(640, 360);
  await sleep(2000);
  await A.page.screenshot({ path: 'test-artifacts/81-production.png' });
  const info = await A.page.evaluate(() => (window as any).__LOOPHUNT__.getState());
  console.log('production game state:', { mode: info.mode, phase: info.phase, hud: info.hudVisible, fps: info.fps, ping: Math.round(info.ping) });
  const errs = A.errors.length + B.errors.length;
  console.log('console errors:', errs);
  await A.ctx.close(); await B.ctx.close(); await browser.close();
  if (errs > 0) process.exit(1);
  console.log('PRODUCTION TEST PASS');
}
main().catch((e) => { console.error('PRODUCTION TEST FAIL:', e); process.exit(1); });
