/**
 * M4 room lifecycle:
 *  - two rooms run simultaneous matches on different maps with no cross-room state
 *  - the host leaving closes only that room; the other room keeps running
 *  - a closed room code no longer joins
 *  - stale client versions are rejected at the hello handshake
 *
 * Run with the server up: npx tsx scripts/server-rooms.ts
 */
import WebSocket from 'ws';
import { helloMessage, PROTOCOL_VERSION } from '../src/shared/config/version';
import type { HelloMsg, RoomMessage, ServerMessage, StateMessage } from '../src/shared/types';

const URL = process.env.LOOPHUNT_WS ?? 'ws://127.0.0.1:3001/ws';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function assert(c: unknown, m: string) {
  if (!c) throw new Error('ASSERT: ' + m);
  console.log('  ✓ ' + m);
}

interface C {
  name: string;
  ws: WebSocket;
  id: string;
  messages: ServerMessage[];
  closed: boolean;
}

function connect(name: string, hello: HelloMsg = helloMessage(name, '#37f0ff', 'pulse')): Promise<C> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL);
    const c: C = { name, ws, id: '', messages: [], closed: false };
    ws.on('open', () => {
      ws.send(JSON.stringify(hello));
      resolve(c);
    });
    ws.on('message', (data) => {
      const msg = JSON.parse(String(data)) as ServerMessage;
      if (msg.type === 'helloOk') c.id = msg.id;
      c.messages.push(msg);
    });
    ws.on('close', () => {
      c.closed = true;
    });
    ws.on('error', reject);
  });
}

function waitFor<T extends ServerMessage>(
  c: C,
  predicate: (m: ServerMessage) => boolean,
  timeout = 20_000,
): Promise<T> {
  const found = c.messages.find(predicate);
  if (found) return Promise.resolve(found as T);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout ${c.name}`)), timeout);
    const poll = setInterval(() => {
      const match = c.messages.find(predicate);
      if (!match) return;
      clearTimeout(timer);
      clearInterval(poll);
      resolve(match as T);
    }, 30);
  });
}

async function readyUp(c: C): Promise<void> {
  c.ws.send(JSON.stringify({ type: 'setReady', ready: true }));
}

async function beginMatch(host: C, players: C[], mapId: string): Promise<void> {
  for (const p of players) await readyUp(p);
  await sleep(150);
  host.ws.send(JSON.stringify({ type: 'startMatch' }));
  for (const c of [host, ...players]) await waitFor(c, (m) => m.type === 'beginMatch', 10_000);
  const begin = await waitFor<{ type: 'beginMatch'; mapId: string }>(host, (m) => m.type === 'beginMatch');
  assert(begin.mapId === mapId, `${host.name} room starts on ${mapId}`);
  await waitFor<StateMessage>(host, (m) => m.type === 'state' && m.phase === 'active', 25_000);
}

async function main(): Promise<void> {
  const aHost = await connect('A-HOST');
  const aPilot = await connect('A-PILOT');
  const bHost = await connect('B-HOST');
  const bPilot = await connect('B-PILOT');
  const all = [aHost, aPilot, bHost, bPilot];
  for (const c of all) await waitFor(c, (m) => m.type === 'helloOk', 5000);

  aHost.ws.send(JSON.stringify({ type: 'createRoom', mapId: 'neon-foundry' }));
  bHost.ws.send(JSON.stringify({ type: 'createRoom', mapId: 'orbital-rift' }));
  const roomA = await waitFor<RoomMessage>(aHost, (m) => m.type === 'room');
  const roomB = await waitFor<RoomMessage>(bHost, (m) => m.type === 'room');
  assert(roomA.code !== roomB.code, 'rooms have distinct codes');
  assert(roomA.mapId === 'neon-foundry' && roomB.mapId === 'orbital-rift', 'rooms hold independent map selections');

  aPilot.ws.send(JSON.stringify({ type: 'joinRoom', code: roomA.code }));
  bPilot.ws.send(JSON.stringify({ type: 'joinRoom', code: roomB.code }));
  await waitFor(aPilot, (m) => m.type === 'room' && m.players.length === 2, 5000);
  await waitFor(bPilot, (m) => m.type === 'room' && m.players.length === 2, 5000);
  assert(true, 'both rooms hold two pilots');

  await beginMatch(aHost, [aPilot], 'neon-foundry');
  await beginMatch(bHost, [bPilot], 'orbital-rift');
  assert(true, 'two matches run simultaneously with distinct maps');

  const stateA = aHost.messages.filter((m): m is StateMessage => m.type === 'state').pop();
  const stateB = bHost.messages.filter((m): m is StateMessage => m.type === 'state').pop();
  assert(!!stateA && !!stateB, 'both rooms emit authoritative state');
  const idsA = new Set(stateA!.players.map((p) => p[0]));
  const idsB = new Set(stateB!.players.map((p) => p[0]));
  assert(
    [...idsA].every((id) => !idsB.has(id)) && idsA.size === 2 && idsB.size === 2,
    'room snapshots contain no cross-room players',
  );

  // Host explicitly leaves room A: only room A closes.
  const bStatesBefore = bHost.messages.filter((m) => m.type === 'state').length;
  aHost.ws.send(JSON.stringify({ type: 'leaveRoom' }));
  const closed = await waitFor<{ type: 'roomClosed'; reason: string }>(
    aPilot,
    (m) => m.type === 'roomClosed',
    5000,
  );
  assert(/ROOM CLOSED/.test(closed.reason), 'non-host pilot notified that the room closed');
  await waitFor(aHost, (m) => m.type === 'notice' && m.message === 'LEFT ROOM', 3000);
  const aStatesAfterClose = aPilot.messages.filter((m) => m.type === 'state').length;
  await sleep(500);
  assert(
    aPilot.messages.filter((m) => m.type === 'state').length === aStatesAfterClose,
    'closed room stops simulating',
  );

  const late = await connect('LATE');
  await waitFor(late, (m) => m.type === 'helloOk', 5000);
  late.ws.send(JSON.stringify({ type: 'joinRoom', code: roomA.code }));
  const lateErr = await waitFor<{ type: 'error'; code: string }>(late, (m) => m.type === 'error', 4000);
  assert(lateErr.code === 'ROOM_NOT_FOUND', 'closed room code no longer joins');
  late.ws.close();

  await sleep(700);
  const bStatesAfter = bHost.messages.filter((m) => m.type === 'state').length;
  assert(bStatesAfter > bStatesBefore, 'the other room keeps simulating after host leave');
  assert(!bPilot.messages.some((m) => m.type === 'roomClosed'), 'the other room never receives a close notice');
  assert(!bHost.closed && !bPilot.closed, 'the other room sockets stay connected');

  // Stale client handshake is rejected.
  const stale = await connect('STALE', { ...helloMessage('STALE', '#37f0ff', 'pulse'), protocol: PROTOCOL_VERSION - 1 });
  const staleErr = await waitFor<{ type: 'error'; code: string }>(stale, (m) => m.type === 'error', 5000);
  assert(staleErr.code === 'VERSION_MISMATCH', 'stale protocol version rejected');
  await sleep(300);
  assert(stale.closed, 'stale client socket closed at handshake');

  for (const c of all) c.ws.close();
  console.log('\nROOM LIFECYCLE TEST PASS');
  process.exit(0);
}

main().catch((e) => {
  console.error('\nROOM LIFECYCLE TEST FAIL:', e);
  process.exit(1);
});
