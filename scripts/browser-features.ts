/**
 * Real-input gameplay feature test:
 * mouse firing, weapon switching/viewmodels, reload, loop scan, echo grenade.
 * Run: npx tsx scripts/browser-features.ts
 */
import { mkdirSync } from 'node:fs';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';

const BASE = 'http://localhost:5173';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'test-artifacts';

interface Session { page: Page; context: BrowserContext; errors: string[] }

async function session(browser: Browser, name: string, color: string, quality: string): Promise<Session> {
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
    ([n, c, q]) => {
      const raw = localStorage.getItem('loophunt.settings.v2');
      const base = raw ? JSON.parse(raw) : {};
      localStorage.setItem('loophunt.settings.v2', JSON.stringify({ ...base, name: n, color: c, quality: q, showFps: true }));
    },
    [name, color, quality] as const,
  );
  return { page, context, errors };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function state(page: Page): Promise<any> {
  return page.evaluate(() => (window as any).__LOOPHUNT__.getState());
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args: ['--no-sandbox'] });
  const A = await session(browser, 'FEAT-A', '#37f0ff', 'medium');
  const B = await session(browser, 'FEAT-B', '#ff5bd5', 'low');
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
  await A.page.click('#lobby-modes [data-mode="classic"]');
  await A.page.waitForFunction(() => document.querySelector('#lobby-mode-label')?.textContent === 'CLASSIC DEATHMATCH');
  await A.page.click('#lobby-modes [data-mode="anchor"]');
  await A.page.waitForFunction(() => document.querySelector('#lobby-mode-label')?.textContent === 'ANCHOR SYNC');
  if (!(await B.page.locator('#lobby-modes [data-mode="anchor"]').isDisabled())) {
    throw new Error('non-host lobby mode controls should be locked');
  }
  await B.page.click('#lobby-ready');
  await A.page.waitForFunction(() => {
    const b = document.querySelector('#lobby-start') as HTMLButtonElement | null;
    return !!b && !b.disabled;
  }, undefined, { timeout: 20_000 });
  await A.page.click('#lobby-start');
  await A.page.waitForFunction(() => !document.querySelector('#hud-root')?.classList.contains('hidden'), undefined, { timeout: 30_000 });
  await sleep(500);
  await A.page.mouse.click(683, 384);
  await A.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().aiming, undefined, { timeout: 10_000 });
  await A.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().phase === 'active', undefined, { timeout: 25_000 });
  await sleep(800);
  console.log('  active phase reached');

  let s = await state(A.page);
  console.log('  start weapon', s.weapon, 'server ammo', s.self?.ammoInMag, 'fps', s.fps);
  if (s.matchMode !== 'anchor') throw new Error('default match mode is not Anchor Sync');
  if (await A.page.locator('#anchor-panel').evaluate((el) => el.classList.contains('hidden'))) {
    throw new Error('anchor HUD panel is hidden');
  }
  const audit = await A.page.evaluate(() => (window as any).__LOOPHUNT__.getVisualAudit());
  const selfGhost = audit.ghosts.find((g: any) => g.self);
  const enemyGhost = audit.ghosts.find((g: any) => !g.self);
  console.log('  visual audit:', {
    ghosts: audit.ghosts.length,
    avatars: audit.avatars.length,
    selfLabel: selfGhost?.ownerLabel,
    enemyLabel: enemyGhost?.ownerLabel,
    ghostMaterial: enemyGhost?.material,
    avatarMaterial: audit.avatars[0]?.material,
  });
  if (!selfGhost || !selfGhost.ownerLabel) throw new Error('own echo lacks owner-only marker');
  if (!enemyGhost) throw new Error('no enemy echo available for visual audit');
  if (enemyGhost.ownerLabel) throw new Error('enemy echo exposes an owner label');
  if (enemyGhost.trail || enemyGhost.ring) throw new Error('enemy echo exposes a trail or ring');
  if (audit.avatars.some((a: any) => a.ownerLabel)) throw new Error('live avatar exposes a nameplate');
  if (enemyGhost.material !== 'MeshStandardMaterial' || audit.avatars[0]?.material !== 'MeshStandardMaterial') {
    throw new Error('live and echo bodies do not share the standard pilot material language');
  }
  await A.page.keyboard.down('Tab');
  await sleep(450);
  const sbHeader = (await A.page.locator('#scoreboard-head').innerText()).toUpperCase();
  await A.page.keyboard.up('Tab');
  if (!sbHeader.includes('LOCKS') || sbHeader.includes('SCORE') || sbHeader.includes('KILLS')) {
    throw new Error(`anchor scoreboard exposes combat points: ${JSON.stringify(sbHeader)}`);
  }

  // Point at the enemy ghost for screenshots (hits are optional here).
  const ghosts = await A.page.evaluate(() => (window as any).__LOOPHUNT__.getGhosts());
  const target = (ghosts as any[]).find((g) => !g.self && g.health > 0);
  if (target) await A.page.evaluate((id) => (window as any).__LOOPHUNT__.aimAtGhost(id), target.id);
  await sleep(250);

  // --- PULSE mouse fire ---
  const ammoBefore = (await state(A.page)).self.ammoInMag;
  await A.page.mouse.down();
  await sleep(240);
  await A.page.mouse.up();
  await sleep(400);
  const pulseState = await state(A.page);
  console.log(`  pulse ammo ${ammoBefore} → ${pulseState.self.ammoInMag}`);
  if (!(pulseState.self.ammoInMag < ammoBefore)) throw new Error('mouse firing did not consume server ammunition');
  await A.page.screenshot({ path: `${OUT}/40-pulse-fire.png` });

  // --- REAPER switch + fire ---
  await A.page.keyboard.press('2');
  await A.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().self?.weapon === 'reaper', undefined, { timeout: 5000 });
  await sleep(250);
  await A.page.screenshot({ path: `${OUT}/41-reaper.png` });
  const reaperBefore = (await state(A.page)).self.ammoInMag;
  await A.page.mouse.down();
  await sleep(220);
  await A.page.mouse.up();
  await sleep(400);
  const reaperAfter = (await state(A.page)).self.ammoInMag;
  console.log(`  reaper ammo ${reaperBefore} → ${reaperAfter}`);
  if (!(reaperAfter < reaperBefore)) throw new Error('reaper did not fire');

  // --- SHOTGUN switch + fire ---
  await A.page.keyboard.press('3');
  await A.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().self?.weapon === 'shotgun', undefined, { timeout: 5000 });
  await sleep(200);
  await A.page.screenshot({ path: `${OUT}/42-shotgun.png` });
  const sgBefore = (await state(A.page)).self.ammoInMag;
  await A.page.mouse.down();
  await sleep(80);
  await A.page.mouse.up();
  await sleep(450);
  const sgAfter = (await state(A.page)).self.ammoInMag;
  console.log(`  shotgun ammo ${sgBefore} → ${sgAfter}`);
  if (!(sgAfter < sgBefore)) throw new Error('shotgun did not fire');

  // --- RAILGUN charge, screenshot, release ---
  await A.page.keyboard.press('4');
  await A.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().self?.weapon === 'railgun', undefined, { timeout: 5000 });
  await sleep(200);
  const railBefore = (await state(A.page)).self.ammoInMag;
  await A.page.mouse.down();
  await sleep(1050);
  const preRelease = await state(A.page);
  console.log('  pre-release rail state:', {
    charging: preRelease.self?.charging,
    chargeMs: preRelease.self?.chargeMs,
    aiming: preRelease.aiming,
    paused: preRelease.paused,
    ammo: preRelease.self?.ammoInMag,
  });
  await A.page.mouse.up();
  await sleep(500);
  const railAfter = (await state(A.page)).self.ammoInMag;
  console.log(`  railgun ammo ${railBefore} → ${railAfter}`, {
    aiming: (await state(A.page)).aiming,
    paused: (await state(A.page)).paused,
    charging: (await state(A.page)).self?.charging,
  });
  await A.page.screenshot({ path: `${OUT}/43-railgun.png` });
  if (!(railAfter < railBefore)) throw new Error('railgun did not fire after charging');

  // --- Reload on pulse ---
  await A.page.keyboard.press('1');
  await A.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().self?.weapon === 'pulse', undefined, { timeout: 5000 });
  await A.page.keyboard.press('r');
  await A.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().self?.reloading, undefined, { timeout: 4000 });
  console.log('  reload started');
  await A.page.screenshot({ path: `${OUT}/44-reloading.png` });
  await A.page.waitForFunction(() => {
    const self = (window as any).__LOOPHUNT__.getState().self;
    return self && !self.reloading && self.ammoInMag === 30;
  }, undefined, { timeout: 5000 });
  console.log('  reload completed');

  // --- Loop Scan ---
  await A.page.keyboard.press('q');
  await sleep(700);
  const notice = await A.page.locator('#center-notice').innerText();
  console.log('  scan notice:', JSON.stringify(notice));
  if (!notice.includes('LOOP SCAN')) throw new Error('loop scan feedback missing');
  await A.page.screenshot({ path: `${OUT}/45-scan.png` });

  // --- Echo grenade ---
  const grenadesBefore = (await state(A.page)).self.grenades;
  await A.page.keyboard.press('g');
  await sleep(900);
  const grenadesAfter = (await state(A.page)).self.grenades;
  console.log(`  grenades ${grenadesBefore} → ${grenadesAfter}`);
  if (!(grenadesAfter < grenadesBefore)) throw new Error('echo grenade was not thrown');
  await A.page.screenshot({ path: `${OUT}/46-grenade.png` });

  // --- Pause when pointer lock is lost, settings layering, resume ---
  await A.page.evaluate(() => document.exitPointerLock());
  await A.page.waitForFunction(() => (window as any).__LOOPHUNT__.getState().paused, undefined, { timeout: 5000 });
  await A.page.waitForSelector('#pause-overlay:not(.hidden)', { timeout: 5000 });
  console.log('  pause on pointer-lock loss');
  await A.page.screenshot({ path: `${OUT}/47-pause.png` });
  await A.page.click('#pause-settings');
  await A.page.waitForSelector('#settings-modal:not(.hidden)', { timeout: 5000 });
  await sleep(300);
  await A.page.screenshot({ path: `${OUT}/48-pause-settings.png` });
  await A.page.click('#settings-done');
  await A.page.waitForSelector('#settings-modal.hidden', { state: 'hidden', timeout: 5000 });
  const stillPaused = await state(A.page);
  if (!stillPaused.paused) throw new Error('closing pause settings resumed the match unexpectedly');
  await A.page.click('#pause-resume');
  await A.page.waitForFunction(() => !(window as any).__LOOPHUNT__.getState().paused, undefined, { timeout: 5000 });
  await A.page.waitForSelector('#pause-overlay.hidden', { state: 'hidden', timeout: 5000 });
  console.log('  resume from pause');
  await sleep(1200);
  const finalState = await state(A.page);
  console.log('  final fps', finalState.fps, 'phase', finalState.phase);
  console.log('Console errors:', A.errors.length + B.errors.length);
  for (const e of [...A.errors, ...B.errors]) console.log(' ✖', e);
  await A.context.close();
  await B.context.close();
  await browser.close();
  if (A.errors.length + B.errors.length > 0) {
    console.log('FEATURES TEST FAILED');
    process.exit(1);
  }
  console.log('FEATURES TEST PASS');
}

main().catch((err) => {
  console.error('FEATURES TEST FAIL:', err);
  process.exit(1);
});
