/**
 * Headless browser smoke test: menus, private room with code, ready/start,
 * pointer engagement, warmup, ghost materialisation, shooting and movement.
 * Uses an installed Chrome binary (no Playwright download required).
 *
 * Run: npx tsx scripts/browser-smoke.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium, type Browser, type BrowserContext, type ConsoleMessage, type Page } from 'playwright';

const BASE = process.env.LOOPHUNT_URL ?? 'http://localhost:5173';
const CHROME = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'test-artifacts';

interface Session {
  page: Page;
  context: BrowserContext;
  errors: string[];
  warnings: string[];
}

function attachLogging(s: Session, label: string): void {
  s.page.on('console', (msg: ConsoleMessage) => {
    const text = `${label} [${msg.type()}] ${msg.text()}`;
    if (msg.type() === 'error') {
      s.errors.push(text);
      console.error(text);
    } else if (msg.type() === 'warning') {
      s.warnings.push(text);
    }
  });
  s.page.on('pageerror', (err) => {
    s.errors.push(`${label} [pageerror] ${err.message}`);
    console.error(`${label} [pageerror]`, err);
  });
}

async function makeSession(browser: Browser, name: string, color: string): Promise<Session> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  const session: Session = { page, context, errors: [], warnings: [] };
  attachLogging(session, name);
  await page.addInitScript(
    ([n, c]) => {
      const raw = localStorage.getItem('loophunt.settings.v2');
      const base = raw ? JSON.parse(raw) : {};
      localStorage.setItem(
        'loophunt.settings.v2',
        JSON.stringify({
          ...base,
          name: n,
          color: c,
          quality: 'low',
          showFps: true,
          sensitivity: 2.2,
        }),
      );
    },
    [name, color] as const,
  );
  return session;
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: CHROME,
    args: [
      '--no-sandbox',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });

  const A = await makeSession(browser, 'NOVA', '#37f0ff');
  const B = await makeSession(browser, 'ECHO', '#ff5bd5');

  console.log('Loading menus…');
  await Promise.all([A.page.goto(BASE, { waitUntil: 'networkidle' }), B.page.goto(BASE, { waitUntil: 'networkidle' })]);
  await A.page.waitForSelector('#btn-play', { state: 'visible', timeout: 20_000 });
  await A.page.waitForSelector('#boot-screen.gone', { timeout: 40_000 });
  await A.page.waitForTimeout(900);
  await A.page.screenshot({ path: `${OUT}/01-menu.png`, timeout: 60_000 });
  console.log('  menu screenshot captured');

  // Create a private room from A and switch the map to Orbital Rift.
  await A.page.click('#btn-create');
  await A.page.waitForSelector('#screen-lobby:not(.hidden)', { timeout: 15_000 });
  const code = (await A.page.locator('#lobby-code').textContent())?.trim() ?? '';
  if (code.length < 4) throw new Error(`bad room code: ${code}`);
  console.log(`  room ${code}`);

  const orbital = A.page.locator('#lobby-maps .map-pick').nth(1);
  await orbital.click();
  await A.page.waitForTimeout(250);
  await A.page.screenshot({ path: `${OUT}/02-lobby.png` });

  // B joins by code through the join modal.
  await B.page.click('#btn-join');
  await B.page.fill('#join-code', code);
  await B.page.click('#join-confirm');
  await B.page.waitForSelector('#screen-lobby:not(.hidden)', { timeout: 15_000 });
  await A.page.waitForFunction(
    (expected) => {
      const el = document.querySelector('#lobby-count');
      return el && el.textContent === expected;
    },
    '2/10',
    { timeout: 10_000 },
  );
  console.log('  both pilots in lobby');

  // B readies up, A launches.
  await B.page.click('#lobby-ready');
  await A.page.waitForFunction(
    () => {
      const btn = document.querySelector('#lobby-start') as HTMLButtonElement | null;
      return !!btn && !btn.disabled && !btn.classList.contains('hidden');
    },
    undefined,
    { timeout: 10_000 },
  );
  await A.page.screenshot({ path: `${OUT}/03-lobby-ready.png` });
  await A.page.click('#lobby-start');

  try {
    await A.page.waitForFunction(() => !document.querySelector('#hud-root')?.classList.contains('hidden'), undefined, { timeout: 30_000 });
    await B.page.waitForFunction(() => !document.querySelector('#hud-root')?.classList.contains('hidden'), undefined, { timeout: 30_000 });
  } catch (err) {
    console.error('HUD did not appear. Errors:');
    for (const e of [...A.errors, ...B.errors]) console.error('  ', e);
    await A.page.screenshot({ path: `${OUT}/failure-A.png` });
    console.error('A state:', await A.page.evaluate(() => {
      const api = (window as unknown as { __LOOPHUNT__?: { getState: () => unknown } }).__LOOPHUNT__;
      return api ? api.getState() : 'no api';
    }));
    throw err;
  }
  console.log('  match HUD online');

  // Engage pointer lock (falls back to virtual aim in headless Chrome).
  await A.page.mouse.click(800, 450);
  await B.page.mouse.click(800, 450);
  await A.page.waitForTimeout(1200);

  const aState = await A.page.evaluate(() => (window as unknown as { __LOOPHUNT__: { getState: () => unknown } }).__LOOPHUNT__.getState());
  console.log('  alpha state:', JSON.stringify(aState).slice(0, 260));
  await A.page.screenshot({ path: `${OUT}/04-deploy.png` });

  console.log('Waiting for warmup + initial echo materialisation (~14s)…');
  await A.page.waitForFunction(
    () => {
      const s = (window as unknown as { __LOOPHUNT__: { getState: () => { phase: string } } }).__LOOPHUNT__.getState();
      return s.phase === 'active';
    },
    undefined,
    { timeout: 25_000 },
  );
  await A.page.waitForTimeout(1500);
  await A.page.screenshot({ path: `${OUT}/05-active.png` });

  const ghosts = (await A.page.evaluate(() => {
    return (window as unknown as { __LOOPHUNT__: { getGhosts: () => unknown[] } }).__LOOPHUNT__.getGhosts();
  })) as { id: string; name: string; self: boolean; x: number; y: number; z: number; health: number }[];
  console.log('  ghosts visible:', JSON.stringify(ghosts));
  const target = ghosts.find((g) => !g.self && g.health > 0);
  if (!target) throw new Error('no enemy ghost found');

  // Centre the enemy echo and capture a close-up of the hologram.
  await A.page.evaluate(
    (id) => (window as unknown as { __LOOPHUNT__: { aimAtGhost: (id: string) => boolean } }).__LOOPHUNT__.aimAtGhost(id),
    target.id,
  );
  await A.page.waitForTimeout(400);
  await A.page.screenshot({ path: `${OUT}/05b-ghost-closeup.png`, clip: { x: 400, y: 120, width: 520, height: 460 } });

  // Commit a fresh loop with a real E keypress and verify the active loop id changes.
  const beforeLoop = await A.page.evaluate(() => {
    const st = (window as unknown as { __LOOPHUNT__: { getState: () => { selfTuple: unknown[] | null } } }).__LOOPHUNT__.getState();
    return st.selfTuple ? (st.selfTuple[9] as number) : 0;
  });
  await A.page.waitForFunction(
    () => {
      const st = (window as unknown as { __LOOPHUNT__: { getState: () => { self: { canCommit: boolean } | null } } }).__LOOPHUNT__.getState();
      return st.self?.canCommit === true;
    },
    undefined,
    { timeout: 8000 },
  );
  await A.page.keyboard.press('e');
  await A.page.waitForFunction(
    (prev) => {
      const st = (window as unknown as { __LOOPHUNT__: { getState: () => { selfTuple: unknown[] | null } } }).__LOOPHUNT__.getState();
      return !!st.selfTuple && (st.selfTuple[9] as number) > prev;
    },
    beforeLoop,
    { timeout: 8000 },
  );
  const afterLoop = await A.page.evaluate(() => {
    const st = (window as unknown as { __LOOPHUNT__: { getState: () => { selfTuple: unknown[] | null } } }).__LOOPHUNT__.getState();
    return st.selfTuple ? (st.selfTuple[9] as number) : 0;
  });
  console.log(`  loop commit: ${beforeLoop} -> ${afterLoop}`);
  if (!(afterLoop > beforeLoop)) throw new Error('loop commit did not produce a new loop');
  await A.page.screenshot({ path: `${OUT}/05c-commit.png` });

  // Move around briefly with real keyboard input.
  await A.page.keyboard.down('w');
  await A.page.waitForTimeout(700);
  await A.page.keyboard.up('w');
  await A.page.waitForTimeout(250);

  // Fire at the enemy echo through the authoritative path.
  const fired = await A.page.evaluate(
    (id) => (window as unknown as { __LOOPHUNT__: { fireAtGhost: (id: string) => boolean } }).__LOOPHUNT__.fireAtGhost(id),
    target.id,
  );
  console.log('  fire sent:', fired);
  await A.page.waitForTimeout(900);

  const targetState = await B.page.evaluate(() => {
    const api = (window as unknown as { __LOOPHUNT__: { getState: () => { self: { health: number } | null } } }).__LOOPHUNT__;
    return api.getState().self;
  });
  console.log('  target self after shot:', JSON.stringify(targetState));
  await A.page.screenshot({ path: `${OUT}/06-combat.png` });

  // Debug inspection camera: close-up of the enemy hologram for visual QA.
  const inspected = await A.page.evaluate(
    (id) => (window as unknown as { __LOOPHUNT__: { inspectGhost: (id: string, d?: number) => boolean } }).__LOOPHUNT__.inspectGhost(id, 4.2),
    target.id,
  );
  console.log('  inspect camera:', inspected);
  await A.page.waitForTimeout(700);
  await A.page.screenshot({ path: `${OUT}/09-ghost-inspect.png` });
  await A.page.screenshot({ path: `${OUT}/09b-ghost-inspect-clip.png`, clip: { x: 380, y: 70, width: 560, height: 560 } });

  const api = () => (window as unknown as { __LOOPHUNT__: {
    setMapVisible: (v: boolean) => void;
    setGhostsVisible: (v: boolean) => void;
    setAvatarsVisible: (v: boolean) => void;
    setWeaponVisible: (v: boolean) => void;
    pause: () => void;
  } }).__LOOPHUNT__;
  await A.page.evaluate(() => (window as unknown as { __LOOPHUNT__: { setMapVisible: (v: boolean) => void } }).__LOOPHUNT__.setMapVisible(false));
  await A.page.waitForTimeout(300);
  await A.page.screenshot({ path: `${OUT}/10-no-map.png`, clip: { x: 380, y: 70, width: 560, height: 560 } });
  await A.page.evaluate(() => (window as unknown as { __LOOPHUNT__: { setMapVisible: (v: boolean) => void } }).__LOOPHUNT__.setMapVisible(true));
  await A.page.evaluate(() => (window as unknown as { __LOOPHUNT__: { setGhostsVisible: (v: boolean) => void } }).__LOOPHUNT__.setGhostsVisible(false));
  await A.page.waitForTimeout(300);
  await A.page.screenshot({ path: `${OUT}/10b-no-ghosts.png`, clip: { x: 380, y: 70, width: 560, height: 560 } });
  await A.page.evaluate(() => (window as unknown as { __LOOPHUNT__: { setGhostsVisible: (v: boolean) => void } }).__LOOPHUNT__.setGhostsVisible(true));
  await A.page.evaluate(() => (window as unknown as { __LOOPHUNT__: { setAvatarsVisible: (v: boolean) => void } }).__LOOPHUNT__.setAvatarsVisible(false));
  await A.page.waitForTimeout(300);
  await A.page.screenshot({ path: `${OUT}/10c-no-avatars.png`, clip: { x: 380, y: 70, width: 560, height: 560 } });
  await A.page.evaluate(() => (window as unknown as { __LOOPHUNT__: { setAvatarsVisible: (v: boolean) => void } }).__LOOPHUNT__.setAvatarsVisible(true));
  await A.page.evaluate(() => (window as unknown as { __LOOPHUNT__: { setWeaponVisible: (v: boolean) => void } }).__LOOPHUNT__.setWeaponVisible(false));
  await A.page.waitForTimeout(300);
  await A.page.screenshot({ path: `${OUT}/10d-no-weapon.png`, clip: { x: 380, y: 70, width: 560, height: 560 } });
  await A.page.evaluate(() => (window as unknown as { __LOOPHUNT__: { setWeaponVisible: (v: boolean) => void } }).__LOOPHUNT__.setWeaponVisible(true));
  await A.page.screenshot({ path: `${OUT}/10e-full.png` });
  const picks = await A.page.evaluate(() => {
    const api = (window as unknown as { __LOOPHUNT__: { pick: (x: number, y: number) => unknown } }).__LOOPHUNT__;
    const out: { pt: [number, number]; hits: unknown }[] = [];
    for (let y = 380; y <= 700; y += 40) {
      for (let x = 360; x <= 760; x += 40) {
        out.push({ pt: [x, y] as [number, number], hits: api.pick(x, y) });
      }
    }
    return out;
  });
  writeFileSync(`${OUT}/picks.json`, JSON.stringify(picks, null, 2));
  console.log('  picks saved');
  void api;

  // Scoreboard overlay + pause overlay screenshots.
  await A.page.keyboard.down('Tab');
  await A.page.waitForTimeout(400);
  await A.page.screenshot({ path: `${OUT}/07-scoreboard.png` });
  await A.page.keyboard.up('Tab');

  await A.page.keyboard.press('Escape');
  await A.page.waitForTimeout(600);
  const pausedByEsc = await A.page.evaluate(() => (window as unknown as { __LOOPHUNT__: { getState: () => { paused: boolean } } }).__LOOPHUNT__.getState().paused);
  if (!pausedByEsc) await A.page.evaluate(() => (window as unknown as { __LOOPHUNT__: { pause: () => void } }).__LOOPHUNT__.pause());
  console.log('  paused by Escape:', pausedByEsc);
  await A.page.waitForTimeout(500);
  await A.page.screenshot({ path: `${OUT}/08-pause.png` });

  console.log('\nConsole errors:', A.errors.length + B.errors.length);
  for (const e of [...A.errors, ...B.errors]) console.log('  ✖', e);
  console.log('Console warnings:', A.warnings.length + B.warnings.length);
  for (const w of [...A.warnings, ...B.warnings].slice(0, 12)) console.log('  ⚠', w);

  await A.context.close();
  await B.context.close();
  await browser.close();
  if (A.errors.length + B.errors.length > 0) {
    console.log('\nBROWSER SMOKE COMPLETED WITH ERRORS');
    process.exit(1);
  }
  console.log('\nBROWSER SMOKE PASS');
}

main().catch((err) => {
  console.error('BROWSER SMOKE FAIL:', err);
  process.exit(1);
});
