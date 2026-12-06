import assert from 'node:assert/strict';
import test from 'node:test';
import { GHOST } from '../constants';
import type { GhostPose } from '../types';
import { colliderFromBox, isGroundedAt, movePlayer, type Collider } from './collision';
import { hasLineOfSight, rayAABB, raycastWorld, rayGhost, raySphere } from './raycast';

const floor = colliderFromBox({ x: 0, y: -0.5, z: 0, w: 60, h: 1, d: 60 });
const wall = colliderFromBox({ x: 3, y: 2, z: 0, w: 1, h: 4, d: 10 });
const step = colliderFromBox({ x: 1.5, y: 0.15, z: 0, w: 1, h: 0.3, d: 6 });

test('player falls onto the floor and is grounded', () => {
  const out = movePlayer({
    x: 0,
    y: 1,
    z: 0,
    vx: 0,
    vy: -10,
    vz: 0,
    dt: 0.1,
    colliders: [floor],
    height: 1.8,
  });
  assert.ok(Math.abs(out.y) < 1e-6);
  assert.equal(out.grounded, true);
  assert.equal(out.vy, 0);
});

test('player is blocked by a wall', () => {
  let out = { x: 0, y: 0, z: 0, vx: 10, vy: 0, vz: 0, grounded: true, hitWall: false };
  let hitWall = false;
  for (let i = 0; i < 60; i++) {
    const step = movePlayer({
      x: out.x,
      y: out.y,
      z: out.z,
      vx: out.vx || 10,
      vy: 0,
      vz: 0,
      dt: 1 / 60,
      colliders: [floor, wall],
      height: 1.8,
    });
    out = { ...step };
    if (step.hitWall) hitWall = true;
    if (step.vx === 0) break;
  }
  assert.ok(out.x < 2.5, `expected blocked before wall, got ${out.x}`);
  assert.equal(hitWall, true);
});

test('player steps up a low ledge', () => {
  const out = movePlayer({
    x: 0,
    y: 0,
    z: 0,
    vx: 8,
    vy: 0,
    vz: 0,
    dt: 0.2,
    colliders: [floor, step],
    height: 1.8,
  });
  assert.ok(out.x > 1.5, `expected to advance onto step, got ${out.x}`);
  assert.ok(Math.abs(out.y - 0.3) < 1e-6, `expected y=0.3, got ${out.y}`);
});

test('grounded probe detects a floor', () => {
  assert.equal(isGroundedAt(0, 0, 0, 0.36, [floor]), true);
  assert.equal(isGroundedAt(0, 2, 0, 0.36, [floor]), false);
});

test('ray vs AABB hits the near face', () => {
  const t = rayAABB(0, 1, 0, 1, 0, 0, 100, wall);
  assert.ok(t !== null);
  assert.ok(Math.abs((t as number) - 2.5) < 1e-6);
});

test('raycastWorld returns closest surface', () => {
  const hit = raycastWorld(0, 1, 0, 1, 0, 0, 100, [floor, wall]);
  assert.ok(hit);
  assert.ok(Math.abs(hit!.t - 2.5) < 1e-6);
});

test('line of sight is blocked by geometry', () => {
  assert.equal(hasLineOfSight(0, 1, 0, 6, 1, 0, [floor, wall]), false);
  assert.equal(hasLineOfSight(0, 1, 5, 6, 1, 5, [floor, wall]), false);
  assert.equal(hasLineOfSight(0, 1, 0, -6, 1, 0, [floor, wall]), true);
});

test('ray vs sphere', () => {
  const t = raySphere(0, 0, 0, 1, 0, 0, 5, 0, 0, 1, 100);
  assert.ok(t !== null && Math.abs((t as number) - 4) < 1e-6);
});

const pose: GhostPose = { x: 0, y: 0, z: 0, yaw: 0, speed: 0, cycle: 0, elapsed: 0, frac: 0, flags: 0 };

test('ghost head is a headshot', () => {
  const hit = rayGhost(0, GHOST.headCenterY, 6, 0, 0, -1, 100, pose);
  assert.ok(hit);
  assert.equal(hit!.headshot, true);
});

test('ghost torso is a body shot', () => {
  const hit = rayGhost(0, 1.0, 6, 0, 0, -1, 100, pose);
  assert.ok(hit);
  assert.equal(hit!.headshot, false);
  assert.ok(Math.abs(hit!.t - (6 - GHOST.radius)) < 0.05);
});

test('ray that misses the ghost returns null', () => {
  const hit = rayGhost(0, 3.0, 6, 0, 0, -1, 100, pose);
  assert.equal(hit, null);
});

test('ghost capsule sits at its interpolated position', () => {
  const moved: GhostPose = { ...pose, x: 4, z: -2 };
  const miss = rayGhost(0, 1.0, 6, 0, 0, -1, 100, pose);
  assert.ok(miss);
  const hit = rayGhost(4, 1.0, 6, 0, 0, -1, 100, moved);
  assert.ok(hit);
});

test('collider helper produces correct bounds', () => {
  const c: Collider = colliderFromBox({ x: 0, y: 1, z: 0, w: 2, h: 4, d: 6 });
  assert.equal(c.minX, -1);
  assert.equal(c.maxY, 3);
  assert.equal(c.maxZ, 3);
});
