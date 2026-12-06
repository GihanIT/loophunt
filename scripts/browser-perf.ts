/** Single rendered client + one headless WS opponent at 1080p. */
import { mkdirSync } from 'node:fs';
import WebSocket from 'ws';
import { chromium } from 'playwright';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function opponent(name: string): Promise<{ ws: WebSocket; id: string; join: (code: string) => Promise<void>; ready: () => void }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket('ws://127.0.0.1:3001/ws');
    let id = '';
    ws.on('open', () => ws.send(JSON.stringify({ type: 'hello', name, color: '#ff5bd5', loadout: 'pulse' })));
    ws.on('message', (d) => {
      try {
        const m = JSON.parse(String(d));
        if (m.type === 'helloOk') {
          id = m.id;
          resolve({
            ws,
            id,
            join: (code) =>
              new Promise<void>((res) => {
                const handler = (data: any) => {
                  const msg = JSON.parse(String(data));
                  if (msg.type === 'room') {
                    ws.off('message', handler);
                    res();
                  }
                };
                ws.on('message', handler);
                ws.send(JSON.stringify({ type: 'joinRoom', code }));
              }),
            ready: () => ws.send(JSON.stringify({ type: 'setReady', ready: true })),
          });
        }
      } catch { /* ignore */ }
    });
    ws.on('error', reject);
  });
}

async function main() {
  mkdirSync('test-artifacts', { recursive: true });
  const opp = await opponent('PERF-OPP');
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  await page.addInitScript(() => {
    const raw = localStorage.getItem('loophunt.settings.v2');
    const base = raw ? JSON.parse(raw) : {};
    localStorage.setItem('loophunt.settings.v2', JSON.stringify({ ...base, name: 'PERF', color: '#37f0ff', quality: 'medium', autoScale: true, showFps: true, resolutionScale: 1 }));
  });
  await page.goto('http://localhost:5173', { waitUntil: 'networkidle' });
  await page.waitForSelector('#btn-play', { state: 'visible' });
  await page.waitForSelector('#boot-screen.gone', { timeout: 45_000 });
  await page.click('#btn-create');
  await page.waitForSelector('#screen-lobby:not(.hidden)');
  const code = (await page.locator('#lobby-code').textContent())!.trim();
  await opp.join(code);
  await page.waitForFunction(() => document.querySelector('#lobby-count')?.textContent === '2/10', undefined, { timeout: 20_000 });
  opp.ready();
  await page.waitForFunction(() => {
    const b = document.querySelector('#lobby-start') as HTMLButtonElement | null;
    return !!b && !b.disabled;
  }, undefined, { timeout: 20_000 });
  await page.click('#lobby-start');
  await page.waitForFunction(() => !document.querySelector('#hud-root')?.classList.contains('hidden'), undefined, { timeout: 40_000 });
  await sleep(500);
  await page.mouse.click(960, 540);
  await page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().phase === 'active', undefined, { timeout: 30_000 });
  await sleep(3000);

  const measure = async (label: string) => {
    const samples: number[] = [];
    for (let i = 0; i < 5; i++) {
      await sleep(1000);
      const info = await page.evaluate(() => (window as any).__LOOPHUNT__.getRenderInfo());
      samples.push(info.fps);
    }
    const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
    const info = await page.evaluate(() => (window as any).__LOOPHUNT__.getRenderInfo());
    console.log(`${label}: avg ${avg.toFixed(1)} fps, now ${info.fps}, ${info.calls} draw calls, ${info.triangles} tris, render ${info.width}x${info.height} @ ${info.resolution.toFixed(2)} ratio (target ${info.quality})`);
    return { avg, info };
  };

  const medium = await measure('MEDIUM 1080p');
  await page.screenshot({ path: 'test-artifacts/60-perf-medium.png' });
  await page.evaluate(() => (window as any).__LOOPHUNT__.settings.set('quality', 'high'));
  await sleep(2500);
  const high = await measure('HIGH 1080p');
  await page.evaluate(() => (window as any).__LOOPHUNT__.settings.set('quality', 'low'));
  await sleep(2500);
  const low = await measure('LOW 1080p');
  await page.screenshot({ path: 'test-artifacts/61-perf-low.png' });
  opp.ws.close();
  await context.close();
  await browser.close();
  const ok = medium.avg >= 45 || (medium.info.resolution < 0.9 && medium.avg >= 40);
  console.log(ok ? 'PERF PASS (playable on integrated GPU)' : 'PERF WARN (below target)');
  if (!ok) process.exit(2);
}
main().catch((e) => { console.error(e); process.exit(1); });
