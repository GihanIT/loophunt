import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeRoomCode, sanitizeName, sanitizeRtt, validateMovement, validateShot } from './validation';

test('sanitizeName strips markup and limits length', () => {
  assert.equal(sanitizeName('  <b>Pilot</b>  '), 'bPilot/b');
  assert.equal(sanitizeName('ABCDEFGHIJKLMNOPQRSTUV'), 'ABCDEFGHIJKLMNOP');
  assert.equal(sanitizeName(''), null);
  assert.equal(sanitizeName('a   b'), 'a b');
  assert.equal(sanitizeName(42), null);
});

test('room codes are normalised and validated', () => {
  assert.equal(normalizeRoomCode(' ab12c '), 'AB12C');
  assert.equal(normalizeRoomCode('!!'), null);
  assert.equal(normalizeRoomCode(123), null);
});

test('rtt is clamped', () => {
  assert.equal(sanitizeRtt(100), 100);
  assert.equal(sanitizeRtt(-4), 0);
  assert.equal(sanitizeRtt(9999), 600);
  assert.equal(sanitizeRtt('x'), 0);
});

test('movement validation allows normal sprint speed', () => {
  // 30Hz packet, sprint speed 9.1 => ~0.30 m per packet
  assert.equal(validateMovement(0, 0, 0, 0.3, 0, 0, 33), true);
  // Teleport of 10m in one packet is rejected
  assert.equal(validateMovement(0, 0, 0, 10, 0, 0, 33), false);
  // Long gap allowance
  assert.equal(validateMovement(0, 0, 0, 5, 0, 0, 1000), true);
});

test('movement validation accepts jump-pad vertical launch', () => {
  assert.equal(validateMovement(0, 0, 0, 0.1, 0.7, 0.1, 33), true);
  assert.equal(validateMovement(0, 5, 0, 0, -3, 0, 33), false);
});

test('shot validation accepts a normal pulse shot', () => {
  const r = validateShot({ x: 0, y: 0, z: -1 }, [{ x: 0, y: 0, z: -1 }], 'pulse');
  assert.ok(r);
  assert.equal(r!.dirs.length, 1);
});

test('shot validation rejects an off-cone pellet', () => {
  const r = validateShot({ x: 0, y: 0, z: -1 }, [{ x: 1, y: 0, z: 0 }], 'railgun');
  assert.equal(r, null);
  const ok = validateShot({ x: 0, y: 0, z: -1 }, [{ x: 0.005, y: 0.005, z: -1 }], 'railgun');
  assert.ok(ok);
});

test('shot validation rejects too many pellets', () => {
  const dirs = Array.from({ length: 13 }, () => ({ x: 0, y: 0, z: -1 }));
  assert.equal(validateShot({ x: 0, y: 0, z: -1 }, dirs, 'shotgun'), null);
  const okDirs = Array.from({ length: 12 }, () => ({ x: 0, y: 0, z: -1 }));
  assert.ok(validateShot({ x: 0, y: 0, z: -1 }, okDirs, 'shotgun'));
});

test('shot validation rejects bad vectors', () => {
  assert.equal(validateShot({ x: 0, y: 0, z: 0 }, [{ x: 0, y: 0, z: -1 }], 'pulse'), null);
  assert.equal(validateShot({ x: 0, y: 0, z: -1 }, [], 'pulse'), null);
});
