import { TAU } from '../constants';
import type { LoopData } from '../types';
import type { LoopWireMessage } from '../types';

/**
 * Compact loop wire format.
 * Each sample: int16 x, int16 y, int16 z (centimetres), uint16 yaw, uint8 flags
 * => 9 bytes per sample => 1800 bytes for a 10 s loop (2400 b64 chars).
 */

const BYTES_PER_SAMPLE = 9;
const POS_SCALE = 100; // 1 cm
const YAW_SCALE = 65535 / TAU;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function encodeLoop(loop: LoopData): string {
  const bytes = new Uint8Array(loop.count * BYTES_PER_SAMPLE);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < loop.count; i++) {
    const off = i * BYTES_PER_SAMPLE;
    view.setInt16(off, Math.round(loop.pos[i * 3] * POS_SCALE), true);
    view.setInt16(off + 2, Math.round(loop.pos[i * 3 + 1] * POS_SCALE), true);
    view.setInt16(off + 4, Math.round(loop.pos[i * 3 + 2] * POS_SCALE), true);
    let yaw = loop.yaw[i] % TAU;
    if (yaw < 0) yaw += TAU;
    view.setUint16(off + 6, Math.round(yaw * YAW_SCALE) & 0xffff, true);
    bytes[off + 8] = loop.flags[i] & 0xff;
  }
  return bytesToBase64(bytes);
}

export function decodeLoop(wire: LoopWireMessage): LoopData {
  const bytes = base64ToBytes(wire.data);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = wire.count;
  const pos = new Float32Array(count * 3);
  const yaw = new Float32Array(count);
  const flags = new Uint8Array(count);
  for (let i = 0; i < count; i++) {
    const off = i * BYTES_PER_SAMPLE;
    pos[i * 3] = view.getInt16(off, true) / POS_SCALE;
    pos[i * 3 + 1] = view.getInt16(off + 2, true) / POS_SCALE;
    pos[i * 3 + 2] = view.getInt16(off + 4, true) / POS_SCALE;
    yaw[i] = view.getUint16(off + 6, true) / YAW_SCALE;
    flags[i] = bytes[off + 8];
  }
  return {
    id: wire.loopId,
    ownerId: wire.ownerId,
    startTime: wire.startTime,
    durationMs: wire.durationMs,
    count,
    pos,
    yaw,
    flags,
  };
}

export function loopToWire(loop: LoopData, reason: 'commit' | 'initial'): LoopWireMessage {
  return {
    type: 'loop',
    ownerId: loop.ownerId,
    loopId: loop.id,
    startTime: loop.startTime,
    durationMs: loop.durationMs,
    count: loop.count,
    data: encodeLoop(loop),
    reason,
  };
}
