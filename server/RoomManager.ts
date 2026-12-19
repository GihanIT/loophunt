import { randomUUID } from 'node:crypto';
import { WebSocket } from 'ws';
import { PLAYER_COLORS } from '../src/shared/constants';
import { MAP_CONTENT_VERSION, PROTOCOL_VERSION } from '../src/shared/config/version';
import { MAP_LIST } from '../src/shared/maps';
import type { ClientMessage, HelloMsg, MapId, ServerMessage } from '../src/shared/types';
import { Room } from './Room';
import { makeSession, type Session } from './session';
import {
  normalizeRoomCode,
  sanitizeColor,
  sanitizeLoadout,
  sanitizeMapId,
  sanitizeName,
  sanitizeRtt,
} from './validation';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateCode(): string {
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return out;
}

export class RoomManager {
  readonly sessions = new Set<Session>();
  readonly rooms = new Map<string, Room>();

  createSession(ws: WebSocket): Session {
    const id = randomUUID().replace(/-/g, '').slice(0, 8);
    const send = (msg: ServerMessage): void => {
      if (ws.readyState === ws.OPEN) {
        try {
          ws.send(JSON.stringify(msg));
        } catch {
          /* socket closing */
        }
      }
    };
    const session = makeSession(id, ws, send);
    this.sessions.add(session);
    ws.on('message', (data) => this.onMessage(session, data.toString()));
    ws.on('close', () => this.onClose(session));
    ws.on('error', () => {
      /* noop — close handler cleans up */
    });
    return session;
  }

  private onMessage(s: Session, raw: string): void {
    const now = Date.now();
    if (now - s.msgWindowStart > 1000) {
      s.msgWindowStart = now;
      s.msgCount = 0;
    }
    s.msgCount++;
    if (s.msgCount > 220) return;
    if (raw.length > 60_000) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== 'object') return;
    const msg = parsed as ClientMessage;
    if (typeof (msg as { type?: unknown }).type !== 'string') return;
    try {
      this.dispatch(s, msg);
    } catch (err) {
      console.error('[net] dispatch error', err);
    }
  }

  private dispatch(s: Session, msg: ClientMessage): void {
    // Ping works at any time (clock sync).
    if (msg.type === 'ping') {
      if (typeof msg.t !== 'number') return;
      s.rtt = sanitizeRtt(msg.rtt ?? s.rtt);
      s.send({ type: 'pong', t: msg.t, serverTime: Date.now() });
      return;
    }
    if (msg.type === 'hello') {
      this.handleHello(s, msg);
      return;
    }
    if (!s.profileReady) return;

    switch (msg.type) {
      case 'createRoom':
        this.createRoom(s, msg.mapId);
        return;
      case 'joinRoom':
        this.joinRoom(s, msg.code);
        return;
      case 'quickPlay':
        this.quickPlay(s);
        return;
      case 'leaveRoom':
        this.leaveRoom(s);
        return;
      case 'setProfile': {
        const name = sanitizeName(msg.name);
        if (name) s.name = name;
        s.color = sanitizeColor(msg.color, s.color);
        s.loadout = sanitizeLoadout(msg.loadout);
        if (s.room && s.room.phase === 'lobby') s.room.refreshLobby();
        return;
      }
      default:
        break;
    }
    if (s.room) s.room.handleMessage(s, msg);
  }

  private handleHello(s: Session, msg: HelloMsg): void {
    if (s.profileReady) return;
    if (msg.protocol !== PROTOCOL_VERSION || msg.mapVersion !== MAP_CONTENT_VERSION) {
      s.send({
        type: 'error',
        code: 'VERSION_MISMATCH',
        message: 'CLIENT BUILD OUT OF DATE — RELOAD THE PAGE',
      });
      try {
        s.ws.close(1008, 'version mismatch');
      } catch {
        /* socket already closing */
      }
      return;
    }
    const name = sanitizeName(msg.name);
    if (!name) {
      s.send({ type: 'error', code: 'INVALID_NAME', message: 'CALLSIGN REQUIRED (1-16 CHARACTERS)' });
      return;
    }
    s.name = name;
    s.color = sanitizeColor(msg.color, PLAYER_COLORS[0]);
    s.loadout = sanitizeLoadout(msg.loadout);
    s.profileReady = true;
    s.send({ type: 'helloOk', id: s.id, serverTime: Date.now() });
  }

  private createRoom(s: Session, mapIdRaw: unknown): void {
    if (s.room) return;
    const mapId = sanitizeMapId(mapIdRaw) ?? 'neon-foundry';
    const code = this.uniqueCode();
    const room = new Room(code, false, (r) => this.rooms.delete(r.code));
    this.rooms.set(code, room);
    this.ensureUniqueColor(room, s);
    room.mapId = mapId;
    room.addPlayer(s);
  }

  private joinRoom(s: Session, codeRaw: unknown): void {
    if (s.room) return;
    const code = normalizeRoomCode(codeRaw);
    if (!code) {
      s.send({ type: 'error', code: 'BAD_CODE', message: 'INVALID ROOM CODE' });
      return;
    }
    const room = this.rooms.get(code);
    if (!room) {
      s.send({ type: 'error', code: 'ROOM_NOT_FOUND', message: 'ROOM NOT FOUND' });
      return;
    }
    if (!room.isOpenForJoin) {
      s.send({
        type: 'error',
        code: 'ROOM_UNAVAILABLE',
        message: room.playerCount >= 10 ? 'ROOM IS FULL' : 'MATCH IN PROGRESS',
      });
      return;
    }
    this.ensureUniqueColor(room, s);
    room.addPlayer(s);
  }

  private quickPlay(s: Session): void {
    if (s.room) return;
    let best: Room | null = null;
    for (const room of this.rooms.values()) {
      if (!room.isPublic || !room.isOpenForJoin) continue;
      if (!best || room.playerCount > best.playerCount) best = room;
    }
    if (best) {
      this.ensureUniqueColor(best, s);
      best.addPlayer(s);
      return;
    }
    const mapId = MAP_LIST[Math.floor(Math.random() * MAP_LIST.length)].id as MapId;
    const code = this.uniqueCode();
    const room = new Room(code, true, (r) => this.rooms.delete(r.code));
    this.rooms.set(code, room);
    room.mapId = mapId;
    this.ensureUniqueColor(room, s);
    room.addPlayer(s);
    s.send({ type: 'notice', message: `PUBLIC LOBBY ${code} CREATED — SHARE THE CODE`, tone: 'info' });
  }

  private leaveRoom(s: Session): void {
    const room = s.room;
    if (!room) return;
    room.removePlayer(s);
    s.room = null;
    s.send({ type: 'notice', message: 'LEFT ROOM', tone: 'info' });
  }

  private onClose(s: Session): void {
    this.sessions.delete(s);
    const room = s.room;
    if (room) {
      s.room = null;
      room.removePlayer(s);
    }
  }

  private ensureUniqueColor(room: Room, s: Session): void {
    const used = new Set([...room.sessions.values()].map((p) => p.color));
    if (!used.has(s.color)) return;
    const free = PLAYER_COLORS.find((c) => !used.has(c));
    if (free) s.color = free;
  }

  private uniqueCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      const code = generateCode();
      if (!this.rooms.has(code)) return code;
    }
    return generateCode() + Date.now().toString(36).slice(-2).toUpperCase();
  }

  stats() {
    return {
      rooms: this.rooms.size,
      sessions: this.sessions.size,
      players: [...this.rooms.values()].reduce((a, r) => a + r.playerCount, 0),
    };
  }
}
