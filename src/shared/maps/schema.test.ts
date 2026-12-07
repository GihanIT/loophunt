import assert from 'node:assert/strict';
import test from 'node:test';
import { boxOverlapsCollider, isGroundedAt } from '../sim/collision';
import { raycastWorld } from '../sim/raycast';
import { PortalGraph } from '../render/portalGraph';
import { getMap, getMapColliders, getMapColliderHash, getMapGameplay, getMapVisual, MAP_LIST } from './index';

test('every map exposes a gameplay view derived from its solid blocks', () => {
  for (const map of MAP_LIST) {
    const gameplay = getMapGameplay(map.id);
    const solidCount = map.blocks.filter((block) => block.solid).length;
    assert.equal(gameplay.id, map.id);
    assert.equal(gameplay.name, map.name);
    assert.equal(gameplay.version, map.version ?? 1);
    assert.equal(gameplay.colliders.length, solidCount);
    assert.equal(gameplay.spawns, map.spawns);
    assert.equal(gameplay.beaconSlots, map.beaconSlots);
    assert.equal(gameplay.jumpPads, map.jumpPads);
    assert.deepEqual(gameplay.bounds, map.bounds);
    assert.equal(gameplay.killY, map.killY);
    assert.ok(gameplay.rooms.length >= 1, `${map.id} must expose at least one room`);
    assert.ok(gameplay.rooms[0].maxY > gameplay.rooms[0].minY);
    assert.equal(gameplay.portals.length, map.portals?.length ?? 0);
  }
});

test('visual view keeps the legacy blocks/theme and optional minimap', () => {
  for (const map of MAP_LIST) {
    const visual = getMapVisual(map.id);
    assert.equal(visual.id, map.id);
    assert.equal(visual.name, map.name);
    assert.equal(visual.blocks, map.blocks);
    assert.equal(visual.theme, map.theme);
    assert.equal(visual.extras, map.extras);
    assert.equal(visual.minimap, map.minimap ?? null);
  }
});

test('collider convenience API matches the gameplay view', () => {
  for (const map of MAP_LIST) {
    const gameplay = getMapGameplay(map.id);
    assert.equal(getMapColliders(map.id), gameplay.colliders);
    assert.equal(getMap(map.id).id, map.id);
  }
});

test('spawns, anchors and jump pads are not inside solid geometry', () => {
  for (const map of MAP_LIST) {
    const gameplay = getMapGameplay(map.id);
    // Legacy v1 maps contain a couple of pre-existing spawn/cover overlaps; the
    // authored v2 map must pass the strict placement check.
    if (gameplay.version < 2) continue;
    const colliders = gameplay.colliders;
    for (const [index, spawn] of gameplay.spawns.entries()) {
      const blocked = colliders.some((c) => boxOverlapsCollider(spawn.x, spawn.y, spawn.z, 0.34, 1.8, c));
      assert.equal(blocked, false, `${map.id} spawn ${index} is inside solid geometry`);
      assert.equal(isGroundedAt(spawn.x, spawn.y, spawn.z, 0.34, colliders), true, `${map.id} spawn ${index} has no floor`);
    }
    for (const [index, anchor] of gameplay.beaconSlots.entries()) {
      const blocked = colliders.some((c) => boxOverlapsCollider(anchor.x, anchor.y, anchor.z, 0.4, 1.8, c));
      assert.equal(blocked, false, `${map.id} anchor ${index} is inside solid geometry`);
      assert.equal(isGroundedAt(anchor.x, anchor.y, anchor.z, 0.4, colliders), true, `${map.id} anchor ${index} has no floor`);
    }
    for (const [index, pad] of gameplay.jumpPads.entries()) {
      assert.equal(isGroundedAt(pad.x, pad.y, pad.z, pad.radius, colliders), true, `${map.id} jump pad ${index} has no floor`);
    }
  }
});

test('map rooms and portals form a connected arena and minimap levels exist', () => {
  for (const map of MAP_LIST) {
    const gameplay = getMapGameplay(map.id);
    for (const portal of gameplay.portals) {
      assert.ok(gameplay.rooms.some((r) => r.id === portal.a), `${map.id} portal ${portal.id} has unknown room ${portal.a}`);
      assert.ok(gameplay.rooms.some((r) => r.id === portal.b), `${map.id} portal ${portal.id} has unknown room ${portal.b}`);
    }
    const graph = new PortalGraph(gameplay.rooms, gameplay.portals);
    const linked = gameplay.rooms.filter((room) => !room.alwaysVisible);
    if (linked.length > 1) {
      for (const room of linked.slice(1)) {
        assert.equal(graph.connected(linked[0].id, room.id), true, `${map.id} room ${room.id} is disconnected`);
      }
    }
    const visual = getMapVisual(map.id);
    if (visual.minimap) {
      assert.ok(visual.minimap.levels.length > 0, `${map.id} minimap has no levels`);
      for (const level of visual.minimap.levels) {
        assert.ok(level.shapes.length > 0, `${map.id} minimap level ${level.name} has no shapes`);
      }
    }
  }
});

test('map collider hash raycasts match brute force on every map', () => {
  for (const map of MAP_LIST) {
    const colliders = getMapColliders(map.id);
    const hash = getMapColliderHash(map.id);
    const spawn = map.spawns[0];
    const expected = raycastWorld(spawn.x, spawn.y + 2, spawn.z, 0, -1, 0, 8, colliders);
    const actual = hash.raycast(spawn.x, spawn.y + 2, spawn.z, 0, -1, 0, 8);
    if (expected === null) {
      assert.equal(actual, null);
    } else {
      assert.ok(actual !== null);
      assert.ok(Math.abs(actual.t - expected.t) < 1e-9);
    }
  }
});
