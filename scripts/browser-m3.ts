/**
 * M3 minimap/HUD completion check: floor switching, objective mode markers,
 * tactical-map legend, viewport fit at 1280x720 and 1920x1080, minimap
 * size/visibility/accessibility settings and zero console errors.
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

  await A.addInitScript(() => {
    const base = JSON.parse(localStorage.getItem('loophunt.settings.v2') || '{}');
    localStorage.setItem(
      'loophunt.settings.v2',
      JSON.stringify({ ...base, name: 'M3-A', color: '#37f0ff', quality: 'low' }),
    );
  });
  await B.addInitScript(() => {
    const base = JSON.parse(localStorage.getItem('loophunt.settings.v2') || '{}');
    localStorage.setItem(
      'loophunt.settings.v2',
      JSON.stringify({ ...base, name: 'M3-B', color: '#ff5bd5', quality: 'low' }),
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
  await A.locator('#lobby-modes [data-mode="classic"]').click();
  await sleep(300);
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
  console.log(`  match active on ${state.mapId} (${state.matchMode})`);
  if (state.matchMode !== 'classic') throw new Error(`expected classic mode, got ${state.matchMode}`);
  const beaconText = (await A.locator('#hud-beacons').textContent()) ?? '';
  if (!/BEACON.*ACTIVE/.test(beaconText)) throw new Error(`classic objective HUD missing: ${beaconText}`);

  // --- Floor switching -----------------------------------------------------
  const startLabel = (await A.locator('#minimap-level').textContent())!.trim();
  const startPixels = await A.locator('#minimap-canvas').evaluate((el) => (el as HTMLCanvasElement).toDataURL().length);
  await A.keyboard.press('PageUp');
  await sleep(250);
  const upLabel = (await A.locator('#minimap-level').textContent())!.trim();
  const upPixels = await A.locator('#minimap-canvas').evaluate((el) => (el as HTMLCanvasElement).toDataURL().length);
  if (upLabel === startLabel) throw new Error(`PageUp did not change floor label (${upLabel})`);
  if (!upLabel.includes('MANUAL') && !upLabel.includes('▲') && !upLabel.includes('▼')) {
    throw new Error(`floor label lacks manual indicator: ${upLabel}`);
  }
  if (upPixels === startPixels) throw new Error('PageUp did not redraw the minimap');
  await A.keyboard.press('PageDown');
  await sleep(250);
  const downLabel = (await A.locator('#minimap-level').textContent())!.trim();
  if (downLabel === upLabel) throw new Error('PageDown did not change floor label');
  console.log(`  floor switch: ${startLabel} -> ${upLabel} -> ${downLabel}`);

  // --- Tactical map at 1280x720 -------------------------------------------
  await A.keyboard.press('m');
  await sleep(300);
  const assertFits = async (tag: string): Promise<void> => {
    const fit = await A.evaluate(() => {
      const panel = document.querySelector('.bigmap-panel') as HTMLElement;
      const canvas = document.querySelector('#bigmap-canvas') as HTMLCanvasElement;
      const rect = panel.getBoundingClientRect();
      return {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        vw: window.innerWidth,
        vh: window.innerHeight,
        canvasWidth: canvas.getBoundingClientRect().width,
        canvasPixels: canvas.toDataURL().length,
      };
    });
    if (fit.left < 0 || fit.top < 0 || fit.right > fit.vw || fit.bottom > fit.vh) {
      throw new Error(`${tag}: tactical map clipped ${JSON.stringify(fit)}`);
    }
    if (fit.canvasWidth > 1021) throw new Error(`${tag}: canvas wider than 1020 (${fit.canvasWidth})`);
    if (fit.canvasPixels < 5000) throw new Error(`${tag}: tactical canvas not drawn`);
  };
  if (await A.locator('#bigmap-overlay').evaluate((el) => el.classList.contains('hidden'))) {
    throw new Error('tactical map did not open');
  }
  const legend = await A.locator('.bigmap-legend span').count();
  if (legend !== 5) throw new Error(`tactical legend has ${legend} entries`);
  await assertFits('1280x720');
  console.log('  1280x720 tactical map fits with 5-entry legend');

  // --- Tactical map at 1920x1080 ------------------------------------------
  await A.setViewportSize({ width: 1920, height: 1080 });
  await sleep(400);
  await assertFits('1920x1080');
  console.log('  1920x1080 tactical map fits');

  // --- Settings: colours, size, visibility --------------------------------
  await A.evaluate(() => {
    (window as any).__LOOPHUNT__.settings.set('minimapColors', 'contrast');
  });
  await sleep(250);
  const contrastVar = await A.locator('#bigmap-overlay').evaluate((el) =>
    getComputedStyle(el).getPropertyValue('--mm-objective').trim(),
  );
  if (contrastVar !== '#ff8ae2') throw new Error(`contrast palette not applied (${contrastVar})`);
  await A.evaluate(() => {
    (window as any).__LOOPHUNT__.settings.set('minimapColors', 'colorblind');
  });
  await sleep(250);
  const colorblindVar = await A.locator('#bigmap-overlay').evaluate((el) =>
    getComputedStyle(el).getPropertyValue('--mm-anchor').trim(),
  );
  if (colorblindVar !== '#ffb000') throw new Error(`colorblind palette not applied (${colorblindVar})`);

  await A.evaluate(() => {
    (window as any).__LOOPHUNT__.settings.set('minimapSize', 'large');
  });
  const largeWidth = await A.locator('#minimap-panel').evaluate((el) => el.getBoundingClientRect().width);
  if (largeWidth < 240) throw new Error(`large minimap width ${largeWidth}`);
  await A.evaluate(() => {
    (window as any).__LOOPHUNT__.settings.set('minimapSize', 'small');
  });
  const smallWidth = await A.locator('#minimap-panel').evaluate((el) => el.getBoundingClientRect().width);
  if (smallWidth > 180) throw new Error(`small minimap width ${smallWidth}`);

  await A.evaluate(() => {
    (window as any).__LOOPHUNT__.settings.set('minimapVisible', false);
  });
  await sleep(150);
  if (!(await A.locator('#minimap-panel').evaluate((el) => el.classList.contains('hidden')))) {
    throw new Error('minimap visibility setting did not hide the panel');
  }
  await A.evaluate(() => {
    (window as any).__LOOPHUNT__.settings.set('minimapVisible', true);
  });
  await sleep(150);
  if (await A.locator('#minimap-panel').evaluate((el) => el.classList.contains('hidden'))) {
    throw new Error('minimap visibility setting did not restore the panel');
  }
  console.log('  size / visibility / accessibility palettes applied');

  await A.keyboard.press('m');
  await sleep(150);
  if (!(await A.locator('#bigmap-overlay').evaluate((el) => el.classList.contains('hidden')))) {
    throw new Error('tactical map did not close');
  }

  if (errors.length > 0) throw new Error(`console errors: ${errors.join(' | ')}`);
  await contextA.close();
  await contextB.close();
  await browser.close();
  console.log('M3 MINIMAP/HUD PASS');
}

main().catch(async (error) => {
  console.error(error);
  await browserRef?.close().catch(() => undefined);
  process.exit(1);
});
