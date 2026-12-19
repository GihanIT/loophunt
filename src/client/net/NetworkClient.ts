import type { WeaponId } from '@shared/config/weapons';
import { helloMessage } from '@shared/config/version';
import type { ClientMessage, ServerMessage } from '@shared/types';

export interface NetworkProfile {
  name: string;
  color: string;
  loadout: WeaponId;
}

/**
 * WebSocket transport + authoritative clock estimation.
 * serverNow() is used by every temporal system to place ghosts on their loop.
 */
export class NetworkClient {
  private ws: WebSocket | null = null;
  private pingTimer: number | null = null;
  private connectResolve: (() => void) | null = null;
  private connectReject: ((err: Error) => void) | null = null;
  private connectTimeout: number | null = null;

  playerId = '';
  rtt = 0;
  offset = 0;
  connected = false;
  lastHelloServerTime = 0;

  onMessage: ((msg: ServerMessage) => void) | null = null;
  onClose: (() => void) | null = null;

  get socket(): WebSocket | null {
    return this.ws;
  }

  connect(profile: NetworkProfile): Promise<void> {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return Promise.resolve();
    }
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${proto}://${location.host}/ws`;
    return new Promise<void>((resolve, reject) => {
      this.connectResolve = resolve;
      this.connectReject = reject;
      let ws: WebSocket;
      try {
        ws = new WebSocket(url);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('WebSocket unavailable'));
        return;
      }
      this.ws = ws;
      this.connectTimeout = window.setTimeout(() => {
        reject(new Error('Connection timed out'));
        try {
          ws.close();
        } catch {
          /* ignore */
        }
      }, 10_000);

      ws.onopen = () => {
        ws.send(JSON.stringify(helloMessage(profile.name, profile.color, profile.loadout) satisfies ClientMessage));
      };
      ws.onmessage = (ev) => {
        let msg: ServerMessage;
        try {
          msg = JSON.parse(String(ev.data)) as ServerMessage;
        } catch {
          return;
        }
        this.handleMessage(msg);
      };
      ws.onerror = () => {
        if (!this.connected) this.failConnect(new Error('NETWORK ERROR'));
      };
      ws.onclose = () => {
        const wasConnected = this.connected;
        this.connected = false;
        this.clearPing();
        if (!wasConnected) this.failConnect(new Error('CONNECTION LOST'));
        this.onClose?.();
      };
    });
  }

  private failConnect(err: Error): void {
    if (this.connectTimeout !== null) {
      clearTimeout(this.connectTimeout);
      this.connectTimeout = null;
    }
    const reject = this.connectReject;
    this.connectResolve = null;
    this.connectReject = null;
    reject?.(err);
  }

  private handleMessage(msg: ServerMessage): void {
    if (msg.type === 'error' && msg.code === 'VERSION_MISMATCH') {
      this.failConnect(new Error(msg.message));
      try {
        this.ws?.close();
      } catch {
        /* ignore */
      }
      return;
    }
    if (msg.type === 'helloOk') {
      this.playerId = msg.id;
      this.connected = true;
      this.lastHelloServerTime = msg.serverTime;
      this.offset = msg.serverTime + this.rtt / 2 - performance.now();
      if (this.connectTimeout !== null) {
        clearTimeout(this.connectTimeout);
        this.connectTimeout = null;
      }
      const resolve = this.connectResolve;
      this.connectResolve = null;
      this.connectReject = null;
      this.startPing();
      resolve?.();
      return;
    }
    if (msg.type === 'pong') {
      const now = performance.now();
      const rtt = Math.max(1, now - msg.t);
      this.rtt = this.rtt > 0 ? this.rtt * 0.7 + rtt * 0.3 : rtt;
      const candidate = msg.serverTime + rtt / 2 - now;
      this.offset = this.offset === 0 ? candidate : this.offset * 0.82 + candidate * 0.18;
      return;
    }
    this.onMessage?.(msg);
  }

  private startPing(): void {
    this.clearPing();
    const ping = () => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      this.ws.send(
        JSON.stringify({
          type: 'ping',
          t: performance.now(),
          rtt: this.rtt,
        } satisfies ClientMessage),
      );
    };
    ping();
    this.pingTimer = window.setInterval(ping, 2000);
  }

  private clearPing(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  serverNow(): number {
    return performance.now() + this.offset;
  }

  send(msg: ClientMessage): boolean {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(msg));
      return true;
    } catch {
      return false;
    }
  }

  disconnect(): void {
    this.clearPing();
    this.connected = false;
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    }
  }
}
