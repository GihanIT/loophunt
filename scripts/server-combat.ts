/**
 * Authoritative combat matrix:
 *   - shotgun multi-pellet damage
 *   - railgun charge + body damage
 *   - pulse fire-rate rejection
 *   - reload locking + completion
 *   - echo grenade damage with LOS
 *
 * Run: npx tsx scripts/server-combat.ts
 */
import WebSocket from 'ws';
import { MOVE, STATUS } from '../src/shared/constants';
import { getMapColliders } from '../src/shared/maps';
import { decodeLoop } from '../src/shared/temporal/encoding';
import { loopPoseAt } from '../src/shared/temporal/loopMath';
import { raycastWorld } from '../src/shared/sim/raycast';
import type { LoopWireMessage, ServerMessage, StateMessage } from '../src/shared/types';

const URL = process.env.LOOPHUNT_WS ?? 'ws://127.0.0.1:3001/ws';
const MAP = 'orbital-rift' as const;

interface Client {
  name: string;
  id: string;
  ws: WebSocket;
  messages: ServerMessage[];
  waiters: { fn: (m: ServerMessage) => boolean; resolve: (m: ServerMessage) => void }[];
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
function tuple(c: Client, id: string) {
  return latestState(c).players.find((t) => t[0] === id);
}
function waitFor<T extends ServerMessage>(c: Client, fn: (m: ServerMessage) => boolean, timeout = 10_000): Promise<T> {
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
function connect(name: string): Promise<Client> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL);
    const c: Client = { name, id: '', ws, messages: [], waiters: [] };
    ws.on('open', () => {
      ws.send(JSON.stringify({ type: 'hello', name, color: '#37f0ff', loadout: 'pulse' }));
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

async function moveA(c: Client, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): Promise<void> {
  const dist = Math.hypot(to.x - from.x, to.z - from.z);
  const steps = Math.max(1, Math.ceil(dist / 0.24));
  const yParts = Math.ceil(Math.abs(to.y - from.y) / 3.5);
  const total = Math.max(steps, yParts);
  for (let i = 1; i <= total; i++) {
    const t = i / total;
    const x = from.x + (to.x - from.x) * t;
    const z = from.z + (to.z - from.z) * t;
    const y = from.y + (to.y - from.y) * t;
    c.ws.send(
      JSON.stringify({
        type: 'input',
        seq: 1000 + i,
        x,
        y,
        z,
        yaw: 0,
        pitch: 0,
        flags: 0,
      }),
    );
    await sleep(34);
  }
  await sleep(180);
}

function findFiringSpot(
  target: { x: number; z: number },
  colliders: ReturnType<typeof getMapColliders>,
  minRadius = 5,
  maxRadius = 9,
): { x: number; y: number; z: number } | null {
  for (let radius = minRadius; radius <= maxRadius; radius += 1) {
    for (let i = 0; i < 24; i++) {
      const angle = (i / 24) * Math.PI * 2;
      const x = target.x + Math.cos(angle) * radius;
      const z = target.z + Math.sin(angle) * radius;
      if (Math.abs(x) > 48 || Math.abs(z) > 38) continue;
      const eye = { x, y: 1.65, z };
      const dx = target.x - eye.x;
      const dy = 1.0 - eye.y;
      const dz = target.z - eye.z;
      const len = Math.hypot(dx, dy, dz);
      const wall = raycastWorld(eye.x, eye.y, eye.z, dx / len, dy / len, dz / len, len, colliders);
      if (!wall) return { x, y: 0, z };
    }
  }
  return null;
}

function fire(c: Client, origin: { x: number; y: number; z: number }, target: { x: number; y: number; z: number }, weapon: string, pellets = 1, charged = false) {
  const dx = target.x - origin.x;
  const dy = target.y - origin.y;
  const dz = target.z - origin.z;
  const len = Math.hypot(dx, dy, dz);
  const dir = { x: dx / len, y: dy / len, z: dz / len };
  c.ws.send(
    JSON.stringify({
      type: 'fire',
      weapon,
      ox: origin.x,
      oy: origin.y,
      oz: origin.z,
      fx: dir.x,
      fy: dir.y,
      fz: dir.z,
      dirs: Array.from({ length: pellets }, () => dir),
      rtt: 0,
      charged,
    }),
  );
}

async function main(): Promise<void> {
  const A = await connect('DMG-A');
  const B = await connect('DMG-B');
  const C = await connect('DMG-C');
  const D = await connect('DMG-D');
  for (const c of [A, B, C, D]) await waitFor(c, (m) => m.type === 'helloOk');
  A.ws.send(JSON.stringify({ type: 'createRoom', mapId: MAP }));
  const room = await waitFor<{ type: 'room'; code: string }>(A, (m) => m.type === 'room');
  for (const c of [B, C, D]) {
    c.ws.send(JSON.stringify({ type: 'joinRoom', code: room.code }));
    await waitFor(c, (m) => m.type === 'room');
    c.ws.send(JSON.stringify({ type: 'setReady', ready: true }));
  }
  await sleep(200);
  A.ws.send(JSON.stringify({ type: 'startMatch' }));
  for (const c of [A, B, C, D]) await waitFor(c, (m) => m.type === 'beginMatch');
  console.log('Waiting for active phase…');
  await waitFor(A, (m) => m.type === 'state' && m.phase === 'active', 20_000);
  await sleep(500);

  const targets = [B, C, D];
  const colliders = getMapColliders(MAP);
  const ghostOf = (c: Client) => {
    const loopMsg = [...c.messages]
      .filter((m): m is LoopWireMessage => m.type === 'loop' && m.ownerId === c.id)
      .sort((a, b) => b.loopId - a.loopId)[0];
    return decodeLoop(loopMsg);
  };
  const loops = new Map<Client, ReturnType<typeof decodeLoop>>();
  for (const t of targets) loops.set(t, ghostOf(t));
  for (const t of targets) {
    const pose = loopPoseAt(loops.get(t)!, Date.now());
    console.log(`  ${t.name} echo at (${pose.x.toFixed(1)}, ${pose.z.toFixed(1)})`);
  }

  const aStart = tuple(A, A.id)!;
  let aPos = { x: aStart[1], y: aStart[2], z: aStart[3] };

  // ---- SHOTGUN on B ----
  const poseB = loopPoseAt(loops.get(B)!, Date.now());
  const spotB = findFiringSpot(poseB, colliders);
  assert(!!spotB, 'found clear line of sight to B echo');
  await moveA(A, aPos, spotB!);
  aPos = spotB!;
  A.ws.send(JSON.stringify({ type: 'switchWeapon', slot: 3 }));
  await waitFor<StateMessage>(A, (m) => m.type === 'state' && m.self.weapon === 'shotgun', 5000);
  const bHealthBefore = latestState(A).players.find((t) => t[0] === B.id)?.[7] ?? 100;
  const aNow = tuple(A, A.id)!;
  const targetBPose = loopPoseAt(loops.get(B)!, Date.now());
  fire(A, { x: aNow[1], y: aNow[2] + MOVE.eyeHeight, z: aNow[3] }, { x: targetBPose.x, y: targetBPose.y + 1.0, z: targetBPose.z }, 'shotgun', 12);
  await sleep(800);
  const bHealthAfter = latestState(A).players.find((t) => t[0] === B.id)?.[7] ?? 100;
  const bDead = latestState(A).players.find((t) => t[0] === B.id)?.[8] === STATUS.DEAD;
  assert(bHealthAfter < bHealthBefore || bDead, `shotgun pellets damaged B echo (${bHealthBefore} → ${bHealthAfter}${bDead ? ', eliminated' : ''})`);

  // ---- RAILGUN on C ----
  const poseC = loopPoseAt(loops.get(C)!, Date.now());
  const spotC = findFiringSpot(poseC, colliders);
  assert(!!spotC, 'found clear line of sight to C echo');
  await moveA(A, aPos, spotC!);
  aPos = spotC!;
  A.ws.send(JSON.stringify({ type: 'switchWeapon', slot: 4 }));
  await waitFor<StateMessage>(A, (m) => m.type === 'state' && m.self.weapon === 'railgun', 5000);
  A.ws.send(JSON.stringify({ type: 'charge', active: true }));
  await sleep(950);
  const cNow = tuple(A, A.id)!;
  const targetCPose = loopPoseAt(loops.get(C)!, Date.now());
  const cBefore = latestState(A).players.find((t) => t[0] === C.id)?.[7] ?? 100;
  fire(A, { x: cNow[1], y: cNow[2] + MOVE.eyeHeight, z: cNow[3] }, { x: targetCPose.x, y: targetCPose.y + 1.0, z: targetCPose.z }, 'railgun', 1, true);
  await sleep(750);
  const cAfter = latestState(A).players.find((t) => t[0] === C.id)?.[7] ?? 100;
  assert(cBefore - cAfter >= 80 || latestState(A).players.find((t) => t[0] === C.id)?.[8] === STATUS.DEAD, `railgun dealt heavy damage (${cBefore} → ${cAfter})`);

  // ---- PULSE fire-rate + reload + grenade on D ----
  const poseD = loopPoseAt(loops.get(D)!, Date.now());
  const spotD = findFiringSpot(poseD, colliders);
  assert(!!spotD, 'found clear line of sight to D echo');
  await moveA(A, aPos, spotD!);
  aPos = spotD!;
  A.ws.send(JSON.stringify({ type: 'switchWeapon', slot: 1 }));
  await waitFor<StateMessage>(A, (m) => m.type === 'state' && m.self.weapon === 'pulse', 5000);
  const dNow = tuple(A, A.id)!;
  const targetDPose = loopPoseAt(loops.get(D)!, Date.now());
  const dChest = { x: targetDPose.x, y: targetDPose.y + 1.0, z: targetDPose.z };
  const hitBefore = A.messages.filter((m) => m.type === 'hitConfirm').length;
  fire(A, { x: dNow[1], y: dNow[2] + MOVE.eyeHeight, z: dNow[3] }, dChest, 'pulse', 1);
  fire(A, { x: dNow[1], y: dNow[2] + MOVE.eyeHeight, z: dNow[3] }, dChest, 'pulse', 1);
  await sleep(650);
  const hitAfter = A.messages.filter((m) => m.type === 'hitConfirm').length;
  assert(hitAfter - hitBefore === 1, 'fire-rate validation rejected the impossible rapid second shot');
  const dHealth = latestState(A).players.find((t) => t[0] === D.id)?.[7] ?? 100;
  assert(dHealth === 83, `pulse dealt 17 damage once (${dHealth})`);

  // Reload lock
  A.ws.send(JSON.stringify({ type: 'reload' }));
  const reloadState = await waitFor<StateMessage>(A, (m) => m.type === 'state' && m.self.reloading, 3000);
  const hitBeforeLocked = A.messages.filter((m) => m.type === 'hitConfirm').length;
  const dTuple = tuple(A, A.id)!;
  fire(A, { x: dTuple[1], y: dTuple[2] + MOVE.eyeHeight, z: dTuple[3] }, dChest, 'pulse', 1);
  await sleep(400);
  const hitAfterLocked = A.messages.filter((m) => m.type === 'hitConfirm').length;
  assert(hitAfterLocked === hitBeforeLocked, 'firing while reloading was rejected');
  await waitFor<StateMessage>(
    A,
    (m) =>
      m.type === 'state' &&
      m.t > reloadState.t + 1200 &&
      !m.self.reloading &&
      m.self.weapon === 'pulse' &&
      m.self.ammoInMag === 30,
    5000,
  );
  assert(true, 'reload completed and refilled the magazine');

  // Grenade from a nearby line-of-sight spot, thrown straight down. The fuse is
  // long enough that a forward throw can overshoot; a vertical drop explodes
  // beside the target without relying on catwalk/roof geometry.
  const poseD2 = loopPoseAt(loops.get(D)!, Date.now());
  const grenadeSpot = findFiringSpot(poseD2, colliders, 2, 4);
  assert(!!grenadeSpot, 'found grenade throw spot');
  await moveA(A, aPos, grenadeSpot!);
  await sleep(250);
  const aTop = tuple(A, A.id)!;
  const hurtBefore = D.messages.filter((m) => m.type === 'hurt').length;
  A.ws.send(
    JSON.stringify({
      type: 'grenadeThrow',
      ox: aTop[1],
      oy: aTop[2] + MOVE.eyeHeight,
      oz: aTop[3],
      dx: 0,
      dy: -1,
      dz: 0,
    }),
  );
  await waitFor(A, (m) => m.type === 'explosion', 4000);
  await sleep(500);
  const hurtAfter = D.messages.filter((m) => m.type === 'hurt').length;
  assert(hurtAfter > hurtBefore, 'echo grenade produced damage on the target echo');

  console.log('\nCOMBAT MATRIX PASS');
  for (const c of [A, B, C, D]) c.ws.close();
  process.exit(0);
}

main().catch((err) => {
  console.error('\nCOMBAT MATRIX FAIL:', err);
  process.exit(1);
});
