/** 10-player room capacity + host migration + match continuity. */
import WebSocket from 'ws';
import type { ServerMessage, StateMessage } from '../src/shared/types';

const URL = 'ws://127.0.0.1:3001/ws';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
function assert(c: unknown, m: string) { if (!c) throw new Error('ASSERT: ' + m); console.log('  ✓ ' + m); }

interface C { name: string; ws: WebSocket; id: string; messages: ServerMessage[]; open: Promise<void>; }
function connect(name: string): Promise<C> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL);
    let onOpenResolve!: () => void;
    const open = new Promise<void>((res) => { onOpenResolve = res; });
    const c: C = { name, ws, id: '', messages: [], open };
    ws.on('open', () => { ws.send(JSON.stringify({ type: 'hello', name, color: '#37f0ff', loadout: 'pulse' })); onOpenResolve(); resolve(c); });
    ws.on('message', (d) => {
      const m = JSON.parse(String(d));
      if (m.type === 'helloOk') c.id = m.id;
      c.messages.push(m);
    });
    ws.on('error', reject);
  });
}
function waitFor<T extends ServerMessage>(c: C, fn: (m: ServerMessage) => boolean, timeout = 20000): Promise<T> {
  const found = c.messages.find(fn);
  if (found) return Promise.resolve(found as T);
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('timeout ' + c.name)), timeout);
    const iv = setInterval(() => {
      const m = c.messages.find(fn);
      if (m) { clearTimeout(t); clearInterval(iv); res(m as T); }
    }, 30);
  });
}
async function main() {
  const clients: C[] = [];
  console.log('Connecting 10 sessions…');
  for (let i = 0; i < 10; i++) clients.push(await connect('P' + (i + 1)));
  await Promise.all(clients.map((c) => c.open));
  for (const c of clients) await waitFor(c, (m) => m.type === 'helloOk');
  const host = clients[0];
  host.ws.send(JSON.stringify({ type: 'createRoom', mapId: 'neon-foundry' }));
  const room = await waitFor<{ type: 'room'; code: string }>(host, (m) => m.type === 'room');
  for (const c of clients.slice(1)) {
    c.ws.send(JSON.stringify({ type: 'joinRoom', code: room.code }));
    await waitFor(c, (m) => m.type === 'room', 5000);
  }
  await sleep(200);
  const roomNow = await waitFor<{ type: 'room'; players: unknown[] }>(host, (m) => m.type === 'room' && m.players.length === 10, 5000);
  assert(roomNow.players.length === 10, 'room holds 10 pilots');

  // 11th pilot rejected.
  const extra = await connect('EXTRA');
  extra.ws.send(JSON.stringify({ type: 'joinRoom', code: room.code }));
  const err = await waitFor<{ type: 'error'; code: string }>(extra, (m) => m.type === 'error', 4000);
  assert(!!err, '11th pilot rejected (room full)');
  extra.ws.close();

  for (const c of clients.slice(1)) c.ws.send(JSON.stringify({ type: 'setReady', ready: true }));
  await sleep(200);
  host.ws.send(JSON.stringify({ type: 'startMatch' }));
  for (const c of clients) await waitFor(c, (m) => m.type === 'beginMatch', 5000);
  console.log('Waiting for active + 10 echoes…');
  const active = await waitFor<StateMessage>(host, (m) => m.type === 'state' && m.phase === 'active', 22000);
  await sleep(700);
  const st = host.messages.filter((m): m is StateMessage => m.type === 'state').sort((a, b) => b.t - a.t)[0];
  assert(st.players.length === 10, 'active snapshot contains 10 players');
  const ghosted = st.players.filter((t) => t[8] === 0 && t[9] > 0).length;
  assert(ghosted === 10, `all 10 echoes active (${ghosted})`);
  const loopMsgs = host.messages.filter((m) => m.type === 'loop');
  assert(new Set(loopMsgs.map((m: any) => m.ownerId)).size === 10, 'initial loop broadcast for every pilot');
  assert(active.type === 'state', 'active state reached');

  // Host disconnects; verify migration and match continuity.
  const oldHostId = host.id;
  clients[0].ws.close();
  const remaining = clients.slice(1);
  await sleep(500);
  const roomAfter = await waitFor<{ type: 'room'; hostId: string; players: unknown[] }>(
    remaining[0],
    (m) => m.type === 'room' && m.players.length === 9 && m.hostId !== oldHostId,
    5000,
  );
  assert(roomAfter.hostId !== oldHostId, 'host migrated after disconnect');
  await sleep(500);
  const live = remaining[0].messages.filter((m): m is StateMessage => m.type === 'state').sort((a, b) => b.t - a.t)[0];
  assert(live.players.length === 9, 'match continued with 9 pilots');

  for (const c of remaining) c.ws.close();
  console.log('\n10-PLAYER TEST PASS');
  process.exit(0);
}
main().catch((e) => { console.error('\n10-PLAYER TEST FAIL:', e); process.exit(1); });
