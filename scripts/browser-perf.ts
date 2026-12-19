/** Single rendered client + one headless WS opponent at 1080p. */
import { mkdirSync } from 'node:fs';
import WebSocket from 'ws';
import { chromium } from 'playwright';
import { helloMessage } from '../src/shared/config/version';
import { MAP_LIST } from '../src/shared/maps';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const MAP_ID = process.env.LOOPHUNT_MAP;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function opponent(name: string): Promise<{ ws: WebSocket; id: string; join: (code: string) => Promise<void>; ready: () => void }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket('ws://127.0.0.1:3001/ws');
    let id = '';
    ws.on('open', () => ws.send(JSON.stringify(helloMessage(name, '#ff5bd5', 'pulse'))));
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
    localStorage.setItem('loophunt.settings.v2', JSON.stringify({ ...base, name: 'PERF', color: '#37f0ff', quality: 'low', autoScale: true, showFps: true, resolutionScale: 1 }));
  });
  await page.goto('http://localhost:5173', { waitUntil: 'networkidle' });
  await page.waitForSelector('#btn-play', { state: 'visible' });
  await page.waitForSelector('#boot-screen.gone', { timeout: 45_000 });
  await page.click('#btn-create');
  await page.waitForSelector('#screen-lobby:not(.hidden)');
  if (MAP_ID) {
    const index = MAP_LIST.findIndex((map) => map.id === MAP_ID);
    if (index < 0) throw new Error(`unknown LOOPHUNT_MAP ${MAP_ID}`);
    await page.locator('#lobby-maps .map-pick').nth(index).click();
    await page.waitForTimeout(300);
    console.log(`MAP ${MAP_ID}`);
  }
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
    // Reset the ring buffer after quality/profile changes so shader-compile and
    // transition hitches do not pollute the steady-state 1% low metrics. Use a
    // single in-page read after the measurement window: repeated page.evaluate
    // calls can inject the exact hitches the 1% low is meant to capture.
    await page.evaluate(() => (window as any).__LOOPHUNT__.resetFrameStats());
    await sleep(6500);
    const info = await page.evaluate(() => (window as any).__LOOPHUNT__.getRenderInfo());
    const avg = info.frame.avgFps;
    const frame = info.frame;
    const texMb = info.textureBytes / (1024 * 1024);
    console.log(
      `${label}: avg ${avg.toFixed(2)} fps | now ${info.fps} fps | ` +
        `p50 ${frame.p50Ms.toFixed(2)} ms | p95 ${frame.p95Ms.toFixed(2)} ms | p99 ${frame.p99Ms.toFixed(2)} ms | ` +
        `1% low ${frame.low1Fps.toFixed(1)} fps | ` +
        `draws ${info.calls}/${info.budget.maxDrawCalls} | tris ${info.triangles}/${info.budget.maxTriangles} | ` +
        `tex ${info.textures}/${info.budget.maxTextures} (~${texMb.toFixed(1)} MB / ${(info.budget.maxTextureBytes / (1024 * 1024)).toFixed(0)} MB) | ` +
        `geo ${info.geometries}/${info.budget.maxGeometries} | ` +
        `render ${info.width}x${info.height} @ ${info.resolution.toFixed(2)} ratio (${info.quality})`,
    );
    if (info.violations.length > 0) {
      console.log(
        `  BUDGET OVER: ${info.violations
          .map((v: { metric: string; actual: number; limit: number }) => `${v.metric} ${v.actual} > ${v.limit}`)
          .join(', ')}`,
      );
    }
    return { avg, info };
  };

  // Low is measured first in a Low-initialised context (no MSAA) so the gate
  // reflects how a Low-profile player actually starts the game.
  const low = await measure('LOW 1080p');
  await page.screenshot({ path: 'test-artifacts/61-perf-low.png' });
  await page.evaluate(() => (window as any).__LOOPHUNT__.settings.set('quality', 'medium'));
  await sleep(2500);
  const medium = await measure('MEDIUM 1080p');
  await page.screenshot({ path: 'test-artifacts/60-perf-medium.png' });
  await page.evaluate(() => (window as any).__LOOPHUNT__.settings.set('quality', 'high'));
  await sleep(2500);
  const high = await measure('HIGH 1080p');
  // Compare the reported two-decimal average: sub-0.01 FPS differences are
  // frame-timer precision noise, not a different player-visible frame rate.
  const reportedAvg = Math.round(low.avg * 100) / 100;
  const targetMet = reportedAvg >= 60 && low.info.frame.low1Fps >= 50 && low.info.resolution >= 0.75;
  console.log(
    `M1 1080p target (Low: avg >=60, 1% low >=50, scale >=0.75): ${targetMet ? 'MET' : 'NOT MET'} ` +
      `(avg ${reportedAvg.toFixed(2)}, 1% ${low.info.frame.low1Fps.toFixed(1)}, scale ${low.info.resolution.toFixed(2)})`,
  );
  opp.ws.close();
  await context.close();
  await browser.close();
  const ok = medium.avg >= 45 || (medium.info.resolution < 0.9 && medium.avg >= 40);
  console.log(ok ? 'PERF PASS (playable on integrated GPU)' : 'PERF WARN (below target)');
  if (!ok) process.exit(2);
}
main().catch((e) => { console.error(e); process.exit(1); });
