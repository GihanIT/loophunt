import { chromium } from 'playwright';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function pageFor(browser: any, name: string) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.setDefaultTimeout(60_000);
  await page.addInitScript(([n]: [string]) => {
    const base = JSON.parse(localStorage.getItem('loophunt.settings.v2') || '{}');
    localStorage.setItem('loophunt.settings.v2', JSON.stringify({ ...base, name: n, quality: 'low' }));
  }, [name]);
  await page.goto('http://localhost:5173', { waitUntil: 'networkidle' });
  await page.waitForSelector('#btn-play', { state: 'visible' });
  await page.waitForSelector('#boot-screen.gone', { timeout: 45_000 });
  return { ctx, page };
}
async function main() {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const A = await pageFor(browser, 'QUICK-A');
  const B = await pageFor(browser, 'QUICK-B');
  await A.page.click('#btn-play');
  await A.page.waitForSelector('#screen-lobby:not(.hidden)', { timeout: 20_000 });
  const codeA = (await A.page.locator('#lobby-code').innerText()).trim();
  await B.page.click('#btn-play');
  await B.page.waitForSelector('#screen-lobby:not(.hidden)', { timeout: 20_000 });
  const codeB = (await B.page.locator('#lobby-code').innerText()).trim();
  console.log('quickplay rooms:', codeA, codeB);
  if (codeA !== codeB) throw new Error('quick play created separate rooms');
  await B.page.waitForFunction(() => document.querySelector('#lobby-count')?.textContent === '2/10', undefined, { timeout: 10_000 });
  await B.page.screenshot({ path: 'test-artifacts/80-quickplay.png' });
  console.log('QUICKPLAY PASS');
  await A.ctx.close();
  await B.ctx.close();
  await browser.close();
}
main().catch((e) => { console.error('QUICKPLAY FAIL:', e); process.exit(1); });
