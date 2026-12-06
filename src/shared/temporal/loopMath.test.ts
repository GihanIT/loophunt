import assert from 'node:assert/strict';
import test from 'node:test';
import { buildLoop, loopBoundary, loopCycleAt, loopPoseAt } from './loopMath';

const H = Math.PI / 2;

const loop = buildLoop({
  id: 1,
  ownerId: 'p1',
  startTime: 1000,
  durationMs: 200,
  samples: [
    { x: 0, y: 0, z: 0, yaw: 0, flags: 1 },
    { x: 10, y: 0, z: 0, yaw: H, flags: 1 },
    { x: 10, y: 0, z: 10, yaw: Math.PI, flags: 1 },
    { x: 0, y: 0, z: 10, yaw: 0, flags: 1 },
  ],
});

test('loop samples at exact times', () => {
  const p0 = loopPoseAt(loop, 1000);
  assert.equal(p0.x, 0);
  assert.equal(p0.z, 0);
  const p1 = loopPoseAt(loop, 1050);
  assert.equal(p1.x, 10);
  assert.equal(p1.z, 0);
});

test('loop interpolates between samples', () => {
  const mid = loopPoseAt(loop, 1025);
  assert.ok(Math.abs(mid.x - 5) < 1e-6);
  assert.ok(Math.abs(mid.z - 0) < 1e-6);
  assert.ok(Math.abs(mid.yaw - Math.PI / 4) < 1e-6);
});

test('loop holds the final sample, then wraps at the cycle boundary', () => {
  const held = loopPoseAt(loop, 1180);
  assert.equal(held.x, 0);
  assert.equal(held.z, 10);
  const wrapped = loopPoseAt(loop, 1200);
  assert.equal(wrapped.x, 0);
  assert.equal(wrapped.z, 0);
  assert.equal(wrapped.cycle, 1);
  assert.equal(loopCycleAt(loop, 1299), 1);
  assert.equal(loopCycleAt(loop, 1300), 1);
  assert.equal(loopCycleAt(loop, 1400), 2);
});

test('loop not active before start time', () => {
  const before = loopPoseAt(loop, 900);
  assert.ok(before.cycle === 0);
  assert.equal(before.frac, 0);
});

test('speed is derived from the recording', () => {
  const p = loopPoseAt(loop, 1025);
  // 10 m in 50 ms => 200 m/s
  assert.ok(Math.abs(p.speed - 200) < 1e-3);
});

test('boundary fades are computed from cycle elapsed time', () => {
  const a = loopPoseAt(loop, 1000);
  const b = loopBoundary(a, 200, 40);
  assert.equal(b.in, 0);
  const c = loopPoseAt(loop, 1100);
  const d = loopBoundary(c, 200, 40);
  assert.equal(d.in, 1);
  assert.equal(d.out, 1);
});

test('yaw wrapping takes the short path', () => {
  const l = buildLoop({
    id: 2,
    ownerId: 'p',
    startTime: 0,
    durationMs: 100,
    samples: [
      { x: 0, y: 0, z: 0, yaw: Math.PI * 1.9, flags: 0 },
      { x: 0, y: 0, z: 0, yaw: Math.PI * 0.1, flags: 0 },
    ],
  });
  const p = loopPoseAt(l, 25);
  // Should rotate +0.2π through 2π, not -1.8π.
  const norm = ((p.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  assert.ok(norm > Math.PI * 1.95 || norm < Math.PI * 0.15);
});

test('a loop repeats identically each 10-second cycle', () => {
  const l = buildLoop({ id: 9, ownerId: 'p', startTime: 5000, durationMs: 1000, samples: [
    { x: 0, y: 0, z: 0, yaw: 0, flags: 0 },
    { x: 4, y: 0, z: 0, yaw: 1, flags: 0 },
    { x: 4, y: 0, z: 4, yaw: 2, flags: 0 },
  ]});
  const a = loopPoseAt(l, 5000 + 420);
  const b = loopPoseAt(l, 5000 + 1000 + 420);
  assert.ok(Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.z - b.z) < 1e-6 && Math.abs(a.yaw - b.yaw) < 1e-6);
  assert.equal(a.cycle + 1, b.cycle);
});
