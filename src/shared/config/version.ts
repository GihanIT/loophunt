import { MAP_LIST } from '../maps';
import type { WeaponId } from './weapons';
import type { HelloMsg } from '../types';

/**
 * Wire protocol version. Bump whenever a client/server message shape or
 * authority rule changes incompatibly; stale clients are rejected at hello.
 */
export const PROTOCOL_VERSION = 2;

function hashContent(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Content hash of every bundled map ID and authored map version. Client and
 * server derive it from the same source, so a stale client build with older
 * collision/minimap data cannot join a newer authoritative server.
 */
export const MAP_CONTENT_VERSION = hashContent(
  MAP_LIST.map((map) => `${map.id}@${map.version ?? 1}`).join('|'),
);

/** Canonical hello payload so the client and test harnesses never drift. */
export function helloMessage(name: string, color: string, loadout: WeaponId): HelloMsg {
  return {
    type: 'hello',
    name,
    color,
    loadout,
    protocol: PROTOCOL_VERSION,
    mapVersion: MAP_CONTENT_VERSION,
  };
}
