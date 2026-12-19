/**
 * Sudden-death activation test. Requires a server started with:
 *   LOOPHUNT_MATCH_MS=30000 npx tsx server/index.ts
 *
 * With no anchor captures at time expiry, the score is tied and the server
 * must enter sudden death instead of ending immediately.
 */
import WebSocket from 'ws';
import { helloMessage } from '../src/shared/config/version';
import type { ServerMessage, StateMessage } from '../src/shared/types';

const URL = process.env.LOOPHUNT_WS ?? 'ws://127.0.0.1:3001/ws';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function connect(name: string): Promise<{ id: string; ws: WebSocket; messages: ServerMessage[] }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL);
    const out = { id: '', ws, messages: [] as ServerMessage[] };
    ws.on('open', () => {
      ws.send(JSON.stringify(helloMessage(name, '#37f0ff', 'pulse')));
      resolve(out);
    });
    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(String(data)) as ServerMessage;
        if (msg.type === 'helloOk') out.id = msg.id;
        out.messages.push(msg);
      } catch {
        /* ignore */
      }
    });
    ws.on('error', reject);
  });
}

function waitFor<T extends ServerMessage>(
  c: { messages: ServerMessage[] },
  fn: (m: ServerMessage) => boolean,
  timeout = 60_000,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(() => {
      const found = c.messages.find(fn);
      if (found) {
        clearInterval(timer);
        resolve(found as T);
      } else if (Date.now() - started > timeout) {
        clearInterval(timer);
        reject(new Error('timeout'));
      }
    }, 100);
  });
}

async function main(): Promise<void> {
  const A = await connect('SUDDEN-A');
  const B = await connect('SUDDEN-B');
  A.ws.send(JSON.stringify({ type: 'createRoom', mapId: 'neon-foundry' }));
  const room = await waitFor<{ type: 'room'; code: string }>(A, (m) => m.type === 'room', 5000);
  B.ws.send(JSON.stringify({ type: 'joinRoom', code: room.code }));
  await waitFor(B, (m) => m.type === 'room', 5000);
  B.ws.send(JSON.stringify({ type: 'setReady', ready: true }));
  await sleep(200);
  A.ws.send(JSON.stringify({ type: 'startMatch' }));
  await waitFor<StateMessage>(A, (m) => m.type === 'state' && m.phase === 'active', 30_000);
  console.log('Active; waiting for match-time expiry with a 0-0 tie…');
  const sudden = await waitFor<StateMessage>(A, (m) => m.type === 'state' && m.suddenDeath, 45_000);
  const state = sudden;
  if (!state.anchor?.suddenDeath) throw new Error('anchor state does not expose sudden death');
  if (state.phase !== 'active') throw new Error('match ended instead of entering sudden death');
  console.log(`  sudden death active; clock ${Math.ceil((state.matchEndsAt - state.t) / 1000)}s`);
  console.log('SUDDEN DEATH TEST PASS');
  A.ws.close();
  B.ws.close();
  process.exit(0);
}

main().catch((e) => {
  console.error('SUDDEN DEATH TEST FAIL:', e);
  process.exit(1);
});
