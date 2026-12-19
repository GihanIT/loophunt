/**
 * Anchor Sync integration:
 *  - default mode is anchor
 *  - live body + active echo alignment captures an anchor
 *  - an opponent entering the zone pauses (contests) progress
 *  - leaving resumes and captures
 *  - the anchor rotates after a capture
 *
 * Run: npx tsx scripts/server-anchor.ts
 */
import WebSocket from 'ws';
import { helloMessage } from '../src/shared/config/version';
import type { ServerMessage, StateMessage } from '../src/shared/types';

const URL = process.env.LOOPHUNT_WS ?? 'ws://127.0.0.1:3001/ws';
const MAP = 'neon-foundry' as const;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Client {
  name: string;
  id: string;
  ws: WebSocket;
  messages: ServerMessage[];
  waiters: { fn: (m: ServerMessage) => boolean; resolve: (m: ServerMessage) => void }[];
  seq: number;
}

function connect(name: string): Promise<Client> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL);
    const c: Client = { name, id: '', ws, messages: [], waiters: [], seq: 100 };
    ws.on('open', () => {
      ws.send(JSON.stringify(helloMessage(name, '#37f0ff', 'pulse')));
      resolve(c);
    });
    ws.on('message', (data) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }
      if (msg.type === 'helloOk') c.id = msg.id;
      c.messages.push(msg);
      for (const w of [...c.waiters]) {
        if (w.fn(msg)) {
          c.waiters.splice(c.waiters.indexOf(w), 1);
          w.resolve(msg);
        }
      }
    });
    ws.on('error', reject);
  });
}

function waitFor<T extends ServerMessage>(c: Client, fn: (m: ServerMessage) => boolean, timeout = 25_000): Promise<T> {
  const found = c.messages.find(fn);
  if (found) return Promise.resolve(found as T);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout ${c.name}`)), timeout);
    c.waiters.push({
      fn,
      resolve: (m) => {
        clearTimeout(timer);
        resolve(m as T);
      },
    });
  });
}

function latestState(c: Client): StateMessage {
  const states = c.messages.filter((m): m is StateMessage => m.type === 'state');
  return states[states.length - 1];
}

function tuple(c: Client, id: string) {
  return latestState(c).players.find((t) => t[0] === id);
}

async function moveTo(c: Client, to: { x: number; y: number; z: number }, step = 0.24): Promise<void> {
  const t = tuple(c, c.id);
  if (!t) throw new Error(`no tuple for ${c.name}`);
  const from = { x: t[1], y: t[2], z: t[3] };
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(dist / step));
  for (let i = 1; i <= steps; i++) {
    const k = i / steps;
    c.ws.send(
      JSON.stringify({
        type: 'input',
        seq: ++c.seq,
        x: from.x + (to.x - from.x) * k,
        y: from.y + (to.y - from.y) * k,
        z: from.z + (to.z - from.z) * k,
        yaw: 0,
        pitch: 0,
        flags: 0,
      }),
    );
    await sleep(33);
  }
  await sleep(120);
}

function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`ASSERT: ${msg}`);
  console.log(`  ✓ ${msg}`);
}

async function main(): Promise<void> {
  const A = await connect('ANCHOR-A');
  const B = await connect('ANCHOR-B');
  await waitFor(A, (m) => m.type === 'helloOk');
  await waitFor(B, (m) => m.type === 'helloOk');
  A.ws.send(JSON.stringify({ type: 'createRoom', mapId: MAP }));
  const room = await waitFor<{ type: 'room'; code: string; mode: string }>(A, (m) => m.type === 'room');
  assert(room.mode === 'anchor', 'new rooms default to Anchor Sync');
  B.ws.send(JSON.stringify({ type: 'joinRoom', code: room.code }));
  await waitFor(B, (m) => m.type === 'room');
  B.ws.send(JSON.stringify({ type: 'setReady', ready: true }));
  await sleep(150);
  A.ws.send(JSON.stringify({ type: 'startMatch' }));
  await waitFor(A, (m) => m.type === 'beginMatch');
  await waitFor(B, (m) => m.type === 'beginMatch');
  await waitFor<StateMessage>(A, (m) => m.type === 'state' && m.phase === 'active', 25_000);
  await sleep(500);

  const state = latestState(A);
  const anchor = state.anchor;
  assert(!!anchor, 'active snapshot exposes the anchor');
  console.log(`  anchor ${anchor!.index} at (${anchor!.x}, ${anchor!.z})`);

  // A records at the anchor; B records far away so their echo cannot contest.
  const far = { x: anchor!.x, y: anchor!.y, z: anchor!.z + 9 };
  await moveTo(A, { x: anchor!.x, y: anchor!.y, z: anchor!.z });
  await moveTo(B, far);
  console.log('  recording anchored loops for both pilots…');
  await sleep(10_800);

  A.ws.send(JSON.stringify({ type: 'commitLoop' }));
  B.ws.send(JSON.stringify({ type: 'commitLoop' }));
  await waitFor(A, (m) => m.type === 'loop' && m.ownerId === A.id && m.reason === 'commit', 6000);
  await waitFor(A, (m) => m.type === 'loop' && m.ownerId === B.id && m.reason === 'commit', 6000);
  await sleep(1200);

  // Wait until A's alignment has begun, then bring B into the zone.
  let progress = 0;
  for (let i = 0; i < 20; i++) {
    progress = latestState(A).self.anchorProgressMs;
    if (progress > 150) break;
    await sleep(100);
  }
  assert(progress > 0, `anchor sync started (${Math.round(progress)}ms)`);

  const healthBeforeEvent = latestState(A).self.health;
  await moveTo(B, { x: anchor!.x, y: anchor!.y, z: anchor!.z + 1.2 });
  const paradoxEvent = await waitFor<{ type: 'paradoxEvent'; x: number; y: number; z: number }>(
    A,
    (m) => m.type === 'paradoxEvent',
    3000,
  );
  assert(!!paradoxEvent, 'live + echo overlap emits an environmental paradox event');
  await sleep(300);
  assert(latestState(A).self.health === healthBeforeEvent, 'paradox event is cosmetic and deals no damage');
  const contestedState = latestState(A);
  assert(contestedState.anchor?.contested === true, 'opponent presence marks the anchor contested');
  const pausedAt = contestedState.self.anchorProgressMs;
  assert(contestedState.self.anchorContested === true, 'charging pilot sees sync paused by contest');
  await sleep(1400);
  const stillPaused = latestState(A).self.anchorProgressMs;
  assert(Math.abs(stillPaused - pausedAt) < 60, `contested progress paused (${Math.round(pausedAt)}ms → ${Math.round(stillPaused)}ms)`);

  // Leave the zone; A should resume and lock the anchor.
  await moveTo(B, far);
  const lock = await waitFor<{ type: 'anchorLock'; playerId: string; locks: number; index: number }>(
    A,
    (m) => m.type === 'anchorLock' && m.playerId === A.id,
    6000,
  );
  assert(lock.locks === 1, 'first anchor lock recorded');
  await sleep(250);
  const after = latestState(A);
  assert(after.anchor?.index !== anchor!.index, 'anchor rotated after capture');
  assert(after.self.anchorProgressMs === 0, 'sync progress reset after capture');

  console.log('\nANCHOR SYNC TEST PASS');
  A.ws.close();
  B.ws.close();
  process.exit(0);
}

main().catch((e) => {
  console.error('ANCHOR SYNC TEST FAIL:', e);
  process.exit(1);
});
