import assert from 'node:assert/strict';
import test from 'node:test';
import { colliderFromBox, type Collider } from './collision';
import { raycastWorld } from './raycast';
import { buildColliderHash, SpatialHash } from './spatialHash';

function overlapsXZ(c: Collider, minX: number, minZ: number, maxX: number, maxZ: number): boolean {
  return c.maxX >= minX && c.minX <= maxX && c.maxZ >= minZ && c.minZ <= maxZ;
}

function makeColliders(): Collider[] {
  const out: Collider[] = [];
  let seed = 123456789;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < 300; i++) {
    const w = 0.5 + rand() * 6;
    const d = 0.5 + rand() * 6;
    const x = (rand() - 0.5) * 100;
    const z = (rand() - 0.5) * 100;
    const h = 0.5 + rand() * 8;
    out.push(colliderFromBox({ x, y: h / 2, z, w, h, d }));
  }
  return out;
}

test('spatial hash query matches brute force', () => {
  const colliders = makeColliders();
  const hash = buildColliderHash(colliders, 8);
  assert.equal(hash.size, colliders.length);

  let seed = 987654321;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let i = 0; i < 100; i++) {
    const x = (rand() - 0.5) * 120;
    const z = (rand() - 0.5) * 120;
    const w = rand() * 20;
    const d = rand() * 20;
    const minX = Math.min(x, x + w);
    const maxX = Math.max(x, x + w);
    const minZ = Math.min(z, z + d);
    const maxZ = Math.max(z, z + d);
    const expected = colliders.filter((c) => overlapsXZ(c, minX, minZ, maxX, maxZ));
    const actual = hash.queryAABB(minX, minZ, maxX, maxZ);
    assert.deepEqual(new Set(actual), new Set(expected));
  }
});

test('spatial hash raycast matches brute force', () => {
  const colliders = makeColliders();
  const hash = buildColliderHash(colliders, 8);

  let seed = 246813579;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let i = 0; i < 100; i++) {
    const ox = (rand() - 0.5) * 120;
    const oy = 0.5 + rand() * 6;
    const oz = (rand() - 0.5) * 120;
    let dx = rand() - 0.5;
    let dy = (rand() - 0.5) * 0.2;
    let dz = rand() - 0.5;
    const len = Math.hypot(dx, dy, dz) || 1;
    dx /= len;
    dy /= len;
    dz /= len;
    const maxDist = 180;
    const expected = raycastWorld(ox, oy, oz, dx, dy, dz, maxDist, colliders);
    const actual = hash.raycast(ox, oy, oz, dx, dy, dz, maxDist);
    if (expected === null) {
      assert.equal(actual, null);
    } else {
      assert.ok(actual !== null);
      assert.ok(Math.abs(actual.t - expected.t) < 1e-9, `t ${actual.t} vs ${expected.t}`);
    }
  }
});

test('invalid cell size is rejected and empty queries are safe', () => {
  assert.throws(() => new SpatialHash(0));
  assert.throws(() => new SpatialHash(-1));
  assert.throws(() => new SpatialHash(Number.NaN));
  const empty = new SpatialHash(4);
  assert.deepEqual(empty.queryAABB(0, 0, 1, 1), []);
  assert.equal(empty.raycast(0, 0, 0, 1, 0, 0, 10), null);
});
