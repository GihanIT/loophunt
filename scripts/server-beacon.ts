/**
 * Beacon scoring: a committed echo parked on an active beacon scores once per
 * loop cycle, with claim de-duplication.
 *
 * Run: npx tsx scripts/server-beacon.ts
 */
import WebSocket from 'ws';
import { helloMessage } from '../src/shared/config/version';
import type { LoopWireMessage, ServerMessage, StateMessage } from '../src/shared/types';

const URL = process.env.LOOPHUNT_WS ?? 'ws://127.0.0.1:3001/ws';
const MAP = 'orbital-rift' as const;

interface Client {
  name: string;
  id: string;
  ws: WebSocket;
  messages: ServerMessage[];
  waiters: { fn: (m: ServerMessage) => boolean; resolve: (m: ServerMessage) => void }[];
  seq: number;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`ASSERT: ${msg}`);
  console.log(`  ✓ ${msg}`);
}
function latestState(c: Client): StateMessage {
  const st = c.messages.filter((m): m is StateMessage => m.type === 'state');
  return st[st.length - 1];
}
function waitFor<T extends ServerMessage>(c: Client, fn: (m: ServerMessage) => boolean, timeout = 15_000): Promise<T> {
  const found = c.messages.find(fn);
  if (found) return Promise.resolve(found as T);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), timeout);
    c.waiters.push({
      fn,
      resolve: (m) => {
        clearTimeout(timer);
        resolve(m as T);
      },
    });
  });
}
function connect(name: string): Promise<Client> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL);
    const c: Client = { name, id: '', ws, messages: [], waiters: [], seq: 500 };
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

async function moveTo(c: Client, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): Promise<void> {
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(dist / 0.3));
  const yParts = Math.ceil(Math.abs(to.y - from.y) / 3.5);
  const total = Math.max(steps, yParts);
  for (let i = 1; i <= total; i++) {
    const t = i / total;
    c.ws.send(
      JSON.stringify({
        type: 'input',
        seq: ++c.seq,
        x: from.x + (to.x - from.x) * t,
        y: from.y + (to.y - from.y) * t,
        z: from.z + (to.z - from.z) * t,
        yaw: 0,
        pitch: 0,
        flags: 0,
      }),
    );
    await sleep(34);
  }
  await sleep(200);
}

async function main(): Promise<void> {
  const A = await connect('BEACON-A');
  const B = await connect('BEACON-B');
  await waitFor(A, (m) => m.type === 'helloOk');
  await waitFor(B, (m) => m.type === 'helloOk');
  A.ws.send(JSON.stringify({ type: 'createRoom', mapId: MAP }));
  const room = await waitFor<{ type: 'room'; code: string }>(A, (m) => m.type === 'room');
  B.ws.send(JSON.stringify({ type: 'joinRoom', code: room.code }));
  await waitFor(B, (m) => m.type === 'room');
  A.ws.send(JSON.stringify({ type: 'setMode', mode: 'classic' }));
  await new Promise((r) => setTimeout(r, 150));
  B.ws.send(JSON.stringify({ type: 'setReady', ready: true }));
  await sleep(150);
  A.ws.send(JSON.stringify({ type: 'startMatch' }));
  await waitFor(A, (m) => m.type === 'beginMatch');
  await waitFor(A, (m) => m.type === 'state' && m.phase === 'active', 20_000);
  console.log('Waiting for the next beacon rotation window…');

  // Wait until we are at the start of a rotation with enough time to act.
  let state = latestState(A);
  let active = state.beacons.filter((b) => b.active);
  let rotateAt = state.beacons[0]?.rotateAt ?? 0;
  while (!(active.length > 0 && rotateAt - Date.now() > 19_000)) {
    const waitMs = Math.max(200, rotateAt - Date.now() + 100);
    await sleep(Math.min(waitMs, 25_000));
    state = latestState(A);
    active = state.beacons.filter((b) => b.active);
    rotateAt = state.beacons[0]?.rotateAt ?? 0;
  }
  console.log(`  active beacons: ${active.map((b) => `${b.id}@(${b.x},${b.y},${b.z})`).join(', ')}`);

  // Pick the active beacon closest to A spawn to keep travel short.
  const spawn = state.players.find((t) => t[0] === A.id)!;
  const sorted = [...active].sort(
    (a, b) => Math.hypot(a.x - spawn[1], a.z - spawn[3]) - Math.hypot(b.x - spawn[1], b.z - spawn[3]),
  );
  const beacon = sorted[0];
  const scoreBefore = latestState(A).players.find((t) => t[0] === A.id)?.[10] ?? 0;
  console.log(`  moving to beacon ${beacon.id} at (${beacon.x}, ${beacon.y}, ${beacon.z})`);
  await moveTo(A, { x: spawn[1], y: spawn[2], z: spawn[3] }, { x: beacon.x, y: beacon.y, z: beacon.z });
  console.log('  recording a stationary echo on the beacon…');
  await sleep(10_500);
  A.ws.send(JSON.stringify({ type: 'commitLoop' }));
  await waitFor<LoopWireMessage>(A, (m) => m.type === 'loop' && m.reason === 'commit', 6000);
  const beaconEvent = await waitFor<{ type: 'beacon'; playerId: string; beaconId: number; points: number }>(
    A,
    (m) => m.type === 'beacon' && m.playerId === A.id,
    6000,
  );
  assert(beaconEvent.type === 'beacon' && beaconEvent.beaconId === beacon.id, 'beacon scoring event fired for the beacon');
  const scoredState = await waitFor<StateMessage>(
    A,
    (m) => m.type === 'state' && (m.players.find((t) => t[0] === A.id)?.[10] ?? 0) >= scoreBefore + 15,
    3000,
  );
  const scoreAfter = scoredState.players.find((t) => t[0] === A.id)?.[10] ?? 0;
  assert(scoreAfter - scoreBefore >= 15, `beacon awarded objective points (${scoreBefore} → ${scoreAfter})`);
  const beaconCount = beaconEvent.type === 'beacon' ? 1 : 0;
  assert(beaconCount === 1, 'first beacon synchronisation counted');

  // No duplicate score inside the same loop cycle.
  await sleep(2200);
  const dupCount = A.messages.filter(
    (m) => m.type === 'beacon' && m.playerId === A.id && m.beaconId === beacon.id,
  ).length;
  assert(dupCount === 1, 'beacon claim de-duplicated within the loop cycle');
  const scoreFinal = latestState(A).players.find((t) => t[0] === A.id)?.[10] ?? 0;
  assert(scoreFinal === scoreAfter, 'no duplicate objective score was applied');

  console.log('\nBEACON TEST PASS');
  A.ws.close();
  B.ws.close();
  process.exit(0);
}

main().catch((err) => {
  console.error('\nBEACON TEST FAIL:', err);
  process.exit(1);
});
