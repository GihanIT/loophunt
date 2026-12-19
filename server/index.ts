import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { NET } from '../src/shared/constants';
import { MAP_CONTENT_VERSION, PROTOCOL_VERSION } from '../src/shared/config/version';
import { RoomManager } from './RoomManager';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const ROOT = resolve(__dirname, '..');
const DIST = join(ROOT, 'dist');
const PORT = Number(process.env.PORT ?? 3001);
const HOST = process.env.HOST ?? '0.0.0.0';

const manager = new RoomManager();

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.map': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
};

function sendJSON(res: ServerResponse, code: number, data: unknown): void {
  const body = JSON.stringify(data);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(body);
}

function serveStatic(req: IncomingMessage, res: ServerResponse): void {
  if (!existsSync(DIST)) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('LOOP HUNT client build not found. Run `npm run build` or use the Vite dev server.');
    return;
  }
  const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
  let filePath = normalize(join(DIST, urlPath));
  if (!filePath.startsWith(DIST)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (existsSync(filePath) && statSync(filePath).isDirectory()) filePath = join(filePath, 'index.html');
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    // SPA fallback
    filePath = join(DIST, 'index.html');
    if (!existsSync(filePath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
  }
  const ext = extname(filePath).toLowerCase();
  const headers: Record<string, string> = {
    'Content-Type': MIME[ext] ?? 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
  };
  try {
    const data = readFileSync(filePath);
    res.writeHead(200, headers);
    res.end(data);
  } catch {
    res.writeHead(500);
    res.end('Read error');
  }
}

const server = createServer((req, res) => {
  const url = (req.url ?? '/').split('?')[0];
  if (url === '/health' || url === '/api/health') {
    sendJSON(res, 200, { ok: true, uptime: process.uptime(), ...manager.stats() });
    return;
  }
  if (url === '/api/info') {
    sendJSON(res, 200, {
      name: 'LOOP HUNT',
      version: '0.1.0',
      maxPlayers: 10,
      protocol: PROTOCOL_VERSION,
      mapVersion: MAP_CONTENT_VERSION,
    });
    return;
  }
  serveStatic(req, res);
});

const wss = new WebSocketServer({
  server,
  path: NET.wsPath,
  maxPayload: NET.maxPayload,
  perMessageDeflate: false,
});

interface AliveSocket extends WebSocket {
  isAlive?: boolean;
}

wss.on('connection', (ws: AliveSocket) => {
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });
  manager.createSession(ws);
});

const heartbeat = setInterval(() => {
  for (const client of wss.clients) {
    const ws = client as AliveSocket;
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {
      /* ignore */
    }
  }
}, 30_000);

const statsTimer = setInterval(() => {
  const stats = manager.stats();
  if (stats.rooms > 0) console.log(`[loophunt] rooms=${stats.rooms} sessions=${stats.sessions} players=${stats.players}`);
}, 60_000);

function lanAddresses(): string[] {
  const out: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const ni of list ?? []) {
      if (ni.family === 'IPv4' && !ni.internal) out.push(ni.address);
    }
  }
  return out;
}

server.listen(PORT, HOST, () => {
  console.log(`\n  LOOP HUNT server online — port ${PORT}`);
  console.log(`  WebSocket: ws://localhost:${PORT}${NET.wsPath}`);
  console.log(`  Static build: ${existsSync(DIST) ? 'serving dist/' : 'not built (use Vite in dev)'}`);
  for (const ip of lanAddresses()) {
    console.log(`  LAN: http://${ip}:5173  (dev)  |  http://${ip}:${PORT} (built)`);
  }
  console.log('');
});

function shutdown(): void {
  console.log('\n[loophunt] shutting down…');
  clearInterval(heartbeat);
  clearInterval(statsTimer);
  for (const client of wss.clients) client.close();
  wss.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('uncaughtException', (err) => {
  console.error('[loophunt] uncaught exception', err);
});
process.on('unhandledRejection', (err) => {
  console.error('[loophunt] unhandled rejection', err);
});
