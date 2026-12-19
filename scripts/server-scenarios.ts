/**
 * Deep authoritative-server scenarios:
 *  - two pilots move to a shared point, record, and commit overlapping loops
 *  - paradox collision damages both owners
 *  - paradox cooldown does not repeat while loops remain overlapped
 *  - shooting a live body cannot damage it; shooting the ghost can
 *  - elimination, respawn, reconstruction and fresh-echo activation
 *
 * Run: npx tsx scripts/server-scenarios.ts
 */
import WebSocket from 'ws';
import { helloMessage } from '../src/shared/config/version';
import { MOVE, STATUS } from '../src/shared/constants';
import { decodeLoop } from '../src/shared/temporal/encoding';
import { loopPoseAt } from '../src/shared/temporal/loopMath';
import { raycastWorld, rayGhost } from '../src/shared/sim/raycast';
import { getMapColliders } from '../src/shared/maps';
import type { LoopData, LoopWireMessage, ServerMessage, StateMessage } from '../src/shared/types';

const URL = process.env.LOOPHUNT_WS ?? 'ws://127.0.0.1:3001/ws';
const MAP = 'orbital-rift' as const;

interface Client {
  name: string;
  id: string;
  ws: WebSocket;
  messages: ServerMessage[];
  waiters: { fn: (m: ServerMessage) => boolean; resolve: (m: ServerMessage) => void; reject: (e: Error) => void }[];
  seq: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function assert(cond: unknown, msg: string): void {
  if (!cond) throw new Error(`ASSERT: ${msg}`);
  console.log(`  ✓ ${msg}`);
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

function waitFor<T extends ServerMessage>(c: Client, fn: (m: ServerMessage) => boolean, timeout = 20_000): Promise<T> {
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
      reject,
    });
  });
}

function latestState(c: Client): StateMessage {
  const states = c.messages.filter((m): m is StateMessage => m.type === 'state');
  return states[states.length - 1];
}

function tuple(c: Client, id: string) {
  const s = latestState(c);
  return s.players.find((t) => t[0] === id);
}

async function moveTo(c: Client, from: { x: number; z: number }, to: { x: number; z: number }, step = 0.24): Promise<void> {
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(dist / step));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const z = from.z + (to.z - from.z) * t;
    c.ws.send(
      JSON.stringify({
        type: 'input',
        seq: ++c.seq,
        x,
        y: 0,
        z,
        yaw: 0,
        pitch: 0,
        flags: 0,
      }),
    );
    await sleep(33);
  }
  await sleep(160);
}

function fireAt(c: Client, origin: { x: number; y: number; z: number }, target: { x: number; y: number; z: number }) {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dz = target.z - origin.z;
  const len = Math.hypot(dx, dy, dz);
  const dir = { x: dx / len, y: dy / len, z: dz / len };
  c.ws.send(
    JSON.stringify({
      type: 'fire',
      weapon: 'pulse',
      ox: origin.x,
      oy: origin.y,
      oz: origin.z,
      fx: dir.x,
      fy: dir.y,
      fz: dir.z,
      dirs: [dir],
      rtt: 0,
      charged: false,
    }),
  );
}

async function main(): Promise<void> {
  const A = await connect('SCEN-A');
  const B = await connect('SCEN-B');
  await waitFor(A, (m) => m.type === 'helloOk');
  await waitFor(B, (m) => m.type === 'helloOk');
  A.ws.send(JSON.stringify({ type: 'createRoom', mapId: MAP }));
  const room = await waitFor<{ type: 'room'; code: string }>(A, (m) => m.type === 'room');
  B.ws.send(JSON.stringify({ type: 'joinRoom', code: room.code }));
  await waitFor(B, (m) => m.type === 'room');
  // Preserve the classic scoring assertions in this regression scenario.
  A.ws.send(JSON.stringify({ type: 'setMode', mode: 'classic' }));
  await waitFor(A, (m) => m.type === 'room' && m.mode === 'classic');
  B.ws.send(JSON.stringify({ type: 'setReady', ready: true }));
  await sleep(150);
  A.ws.send(JSON.stringify({ type: 'startMatch' }));
  await waitFor(A, (m) => m.type === 'beginMatch');
  await waitFor(B, (m) => m.type === 'beginMatch');
  console.log('Match starting; waiting for active phase…');
  await waitFor<StateMessage>(A, (m) => m.type === 'state' && m.phase === 'active', 20_000);
  await sleep(600);

  const startA = tuple(A, A.id);
  const startB = tuple(B, B.id);
  assert(!!startA && !!startB, 'spawn positions available');
  console.log(`  spawns: A(${startA![1]},${startA![3]}) B(${startB![1]},${startB![3]})`);

  // Both pilots converge on the same point and stand still long enough for the
  // entire 10-second recording to be stationary there.
  await moveTo(A, { x: startA![1], z: startA![3] }, { x: 0, z: 13 });
  await moveTo(B, { x: startB![1], z: startB![3] }, { x: 0, z: 13 });
  console.log('  standing at shared point for full recording window…');
  await sleep(11_000);

  // Ensure commit is available (initial cooldown), then commit both.
  A.ws.send(JSON.stringify({ type: 'commitLoop' }));
  B.ws.send(JSON.stringify({ type: 'commitLoop' }));
  const commitA = await waitFor<LoopWireMessage>(
    A,
    (m) => m.type === 'loop' && m.reason === 'commit' && m.ownerId === A.id,
    6000,
  );
  const commitB = await waitFor<LoopWireMessage>(
    A,
    (m) => m.type === 'loop' && m.reason === 'commit' && m.ownerId === B.id,
    6000,
  );
  assert(commitA.ownerId === A.id && commitB.ownerId === B.id, 'both pilots committed new loops');
  const loopA = decodeLoop(commitA);
  const loopB = decodeLoop(commitB);
  assert(loopA.count >= 190 && loopB.count >= 190, 'committed loops contain the full recording');

  await sleep(1200);
  const paradox = await waitFor<{ type: 'paradox'; aId: string; bId: string; damage: number }>(
    A,
    (m) => m.type === 'paradox',
    5000,
  );
  assert(paradox.type === 'paradox', 'paradox collision event fired');
  const hurtA = await waitFor<StateMessage>(
    A,
    (m) => m.type === 'state' && (m.players.find((t) => t[0] === A.id)?.[7] ?? 100) < 100,
    3000,
  );
  const hurtB = await waitFor<StateMessage>(
    B,
    (m) => m.type === 'state' && (m.players.find((t) => t[0] === B.id)?.[7] ?? 100) < 100,
    3000,
  );
  const healthA = hurtA.players.find((t) => t[0] === A.id)?.[7];
  const healthB = hurtB.players.find((t) => t[0] === B.id)?.[7];
  assert(healthA === 86 && healthB === 86, `both paradox owners damaged (A=${healthA}, B=${healthB})`);

  console.log('  checking paradox cooldown while echoes remain overlapped…');
  await sleep(6800);
  const stA2 = latestState(A);
  const healthA2 = stA2.players.find((t) => t[0] === A.id)?.[7];
  assert(healthA2 === 86, 'overlapping loops did not retrigger paradox without separation');

  // Move the live bodies apart without committing; echoes remain at the shared point.
  const liveA = tuple(A, A.id);
  const liveB = tuple(B, B.id);
  await moveTo(A, { x: liveA![1], z: liveA![3] }, { x: -7, z: 8 });
  await moveTo(B, { x: liveB![1], z: liveB![3] }, { x: 7, z: 8 });
  await sleep(400);

  const aPos = tuple(A, A.id)!;
  const bPos = tuple(B, B.id)!;
  const aEye = { x: aPos[1], y: aPos[2] + MOVE.eyeHeight, z: aPos[3] };
  const bLiveChest = { x: bPos[1], y: bPos[2] + 1.0, z: bPos[3] };
  const ghostBPose = loopPoseAt(loopB, Date.now());

  // Confirm geometry: the live-body ray should not intersect the echo's capsule.
  const rayDir = {
    x: bLiveChest.x - aEye.x,
    y: bLiveChest.y - aEye.y,
    z: bLiveChest.z - aEye.z,
  };
  const rayLen = Math.hypot(rayDir.x, rayDir.y, rayDir.z);
  const wall = raycastWorld(
    aEye.x,
    aEye.y,
    aEye.z,
    rayDir.x / rayLen,
    rayDir.y / rayLen,
    rayDir.z / rayLen,
    120,
    getMapColliders(MAP),
  );
  console.log(
    `  live-body shot: dist=${rayLen.toFixed(1)}m wall=${wall ? wall.t.toFixed(1) : 'none'} echo=(${ghostBPose.x.toFixed(1)},${ghostBPose.z.toFixed(1)})`,
  );

  const hitBefore = A.messages.filter((m) => m.type === 'hitConfirm').length;
  fireAt(A, aEye, bLiveChest);
  await sleep(800);
  const hitAfter = A.messages.filter((m) => m.type === 'hitConfirm').length;
  assert(hitAfter === hitBefore, 'shooting a live pilot produced no ghost hit');
  const backlash = await waitFor<{ type: 'backlash'; amount: number; health: number }>(
    A,
    (m) => m.type === 'backlash',
    1500,
  );
  const healthAfterBacklash = latestState(A).players.find((t) => t[0] === A.id)?.[7];
  const victimHealth = latestState(A).players.find((t) => t[0] === B.id)?.[7];
  assert(backlash.amount === 12 && backlash.health === healthAfterBacklash, 'backlash damaged the shooter');
  assert(healthAfterBacklash === 74, `shooter lost 12 integrity (${healthAfterBacklash})`);
  assert(victimHealth === 86, `live pilot was not damaged by backlash (${victimHealth})`);

  // Now shoot the actual echo repeatedly until the owner is eliminated.
  const freshLoopB = [...B.messages]
    .filter((m): m is LoopWireMessage => m.type === 'loop' && m.ownerId === B.id)
    .sort((a, b) => b.loopId - a.loopId)[0];
  const ghostLoop = decodeLoop(freshLoopB);
  const pose = loopPoseAt(ghostLoop, Date.now());
  const target = { x: pose.x, y: pose.y + 1.0, z: pose.z };
  console.log('  DEBUG aim:', {
    target,
    pose,
    loopStart: ghostLoop.startTime,
    now: Date.now(),
    aTuple: tuple(A, A.id),
    bTuple: tuple(B, B.id),
    bHealth: latestState(A).players.find((t) => t[0] === B.id)?.[7],
    aAmmo: latestState(A).self.ammoInMag,
    bLoopId: latestState(A).players.find((t) => t[0] === B.id)?.[9],
    sample0: [ghostLoop.pos[0], ghostLoop.pos[1], ghostLoop.pos[2]],
  });
  {
    const eye = { x: tuple(A, A.id)![1], y: tuple(A, A.id)![2] + MOVE.eyeHeight, z: tuple(A, A.id)![3] };
    const ddx = target.x - eye.x;
    const ddy = target.y - eye.y;
    const ddz = target.z - eye.z;
    const dl = Math.hypot(ddx, ddy, ddz);
    const dir = { x: ddx / dl, y: ddy / dl, z: ddz / dl };
    const wall = raycastWorld(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, 140, getMapColliders(MAP));
    const localHit = rayGhost(eye.x, eye.y, eye.z, dir.x, dir.y, dir.z, wall?.t ?? 140, pose);
    console.log('  DEBUG local ray:', { eye, target, dir, wall: wall?.t, localHit, loopPos: [pose.x, pose.y, pose.z] });
  }
  const hitsNeeded = 8;
  let hits = 0;
  for (let i = 0; i < hitsNeeded; i++) {
    const before = A.messages.filter((m) => m.type === 'hitConfirm').length;
    const st = tuple(A, A.id)!;
    const eye = { x: st[1], y: st[2] + MOVE.eyeHeight, z: st[3] };
    const shotsBefore = B.messages.filter((m) => m.type === 'shot').length;
    const ammoBefore = latestState(A).self.ammoInMag;
    fireAt(A, eye, target);
    await sleep(220);
    const after = A.messages.filter((m) => m.type === 'hitConfirm').length;
    if (after > before) hits++;
    if (i === 0) {
      console.log('  DEBUG shot:', {
        eye,
        ammoBefore,
        ammoAfter: latestState(A).self.ammoInMag,
        shotsBroadcast: B.messages.filter((m) => m.type === 'shot').length - shotsBefore,
        bStatus: latestState(A).players.find((t) => t[0] === B.id)?.[8],
        bHealth: latestState(A).players.find((t) => t[0] === B.id)?.[7],
        latestHit: A.messages.filter((m) => m.type === 'hitConfirm').slice(-1)[0],
        shot: B.messages.filter((m) => m.type === 'shot').slice(-1)[0],
      });
    }
    const dead = latestState(B).players.find((t) => t[0] === B.id)?.[8] === STATUS.DEAD;
    if (dead) break;
  }
  assert(hits >= 5, `authoritative hits registered (${hits})`);
  const elim = await waitFor<{ type: 'elim'; victimId: string; killerId: string }>(
    A,
    (m) => m.type === 'elim' && m.victimId === B.id,
    5000,
  );
  assert(elim.type === 'elim' && elim.killerId === A.id, 'elimination credited to the shooter');
  const deadState = await waitFor<StateMessage>(
    B,
    (m) => m.type === 'state' && m.players.find((t) => t[0] === B.id)?.[8] === STATUS.DEAD,
    3000,
  );
  const bDead = deadState.players.find((t) => t[0] === B.id);
  assert(bDead?.[8] === STATUS.DEAD, 'victim entered DEAD state');
  const aScore = latestState(A).players.find((t) => t[0] === A.id)?.[10];
  assert((aScore ?? 0) >= 100, `killer earned elimination points (${aScore})`);

  console.log('  waiting for respawn + reconstruction…');
  const respawn = await waitFor<{ type: 'respawn'; id: string }>(B, (m) => m.type === 'respawn' && m.id === B.id, 6000);
  assert(respawn.type === 'respawn', 'respawn event received');
  const tAfterRespawn = Date.now();
  const afterRespawn = await waitFor<StateMessage>(
    B,
    (m) => m.type === 'state' && m.t > tAfterRespawn && m.players.find((t) => t[0] === B.id)?.[8] === STATUS.RECON,
    3000,
  );
  const bRecon = afterRespawn.players.find((t) => t[0] === B.id);
  assert(bRecon?.[8] === STATUS.RECON, 'respawned pilot is reconstructing (not targetable)');

  const reconStart = Date.now();
  const markerT = afterRespawn.t;
  await waitFor<StateMessage>(
    B,
    (m) =>
      m.type === 'state' &&
      m.t > markerT + 9000 &&
      m.players.find((t) => t[0] === B.id)?.[8] === STATUS.ACTIVE,
    16_000,
  );
  const reconElapsed = Date.now() - reconStart;
  console.log(`  reconstruction took ${(reconElapsed / 1000).toFixed(1)}s`);
  assert(reconElapsed > 9000 && reconElapsed < 14_000, 'reconstruction honoured the 10s recording window');
  const finalB = latestState(B).players.find((t) => t[0] === B.id);
  assert(finalB?.[7] === 100, 'respawn restored full integrity');
  assert((finalB?.[9] ?? 0) > (freshLoopB.loopId ?? 0), 'a fresh echo loop was activated');

  console.log('\nSCENARIO PASS');
  A.ws.close();
  B.ws.close();
  process.exit(0);
}

main().catch((err) => {
  console.error('\nSCENARIO FAIL:', err);
  process.exit(1);
});
