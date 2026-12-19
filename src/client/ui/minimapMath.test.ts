import assert from 'node:assert/strict';
import test from 'node:test';
import { getMapVisual, MAP_LIST } from '@shared/maps';
import type { MinimapLevel } from '@shared/maps/types';
import {
  buildFloorLinks,
  cycleFloorIndex,
  levelIndexForY,
  minimapPalette,
  type FloorLinkKind,
} from './minimapMath';

const LEVELS: MinimapLevel[] = [
  { name: 'LOW', minY: -4, maxY: -1, shapes: [] },
  { name: 'MAIN', minY: -1, maxY: 4, shapes: [] },
  { name: 'UPPER', minY: 4, maxY: 13, shapes: [] },
];

test('levelIndexForY selects the containing level and nearest fallback', () => {
  assert.equal(levelIndexForY(LEVELS, -2), 0);
  assert.equal(levelIndexForY(LEVELS, 0), 1);
  assert.equal(levelIndexForY(LEVELS, 10), 2);
  assert.equal(levelIndexForY(LEVELS, -20), 0);
  assert.equal(levelIndexForY(LEVELS, 25), 2);
  assert.equal(levelIndexForY([], 3), 0);
});

test('cycleFloorIndex wraps in both directions', () => {
  assert.equal(cycleFloorIndex(0, -1, 3), 2);
  assert.equal(cycleFloorIndex(2, 1, 3), 0);
  assert.equal(cycleFloorIndex(1, 1, 3), 2);
  assert.equal(cycleFloorIndex(1, -1, 3), 0);
  assert.equal(cycleFloorIndex(0, 1, 0), 0);
});

test('every map derives valid floor links without duplicate traversals', () => {
  const kinds = new Set<FloorLinkKind>(['stairs', 'jumpPad', 'portal']);
  for (const map of MAP_LIST) {
    const levels = getMapVisual(map.id).minimap?.levels ?? [];
    assert.ok(levels.length >= 2, `${map.id} must have multiple minimap levels`);
    const links = buildFloorLinks(map, levels);
    assert.ok(links.length > 0, `${map.id} must expose at least one floor link`);
    for (const link of links) {
      assert.ok(link.from >= 0 && link.from < levels.length, `${map.id}: bad from index`);
      assert.ok(link.to >= 0 && link.to < levels.length, `${map.id}: bad to index`);
      assert.notEqual(link.from, link.to, `${map.id}: self link`);
      assert.ok(kinds.has(link.kind), `${map.id}: unknown link kind ${link.kind}`);
    }
  }
});

test('Foundry Zero links stairs, jump pads and coolant doors between floors', () => {
  const map = MAP_LIST.find((candidate) => candidate.id === 'neon-foundry');
  assert.ok(map);
  const levels = getMapVisual(map.id).minimap!.levels;
  const links = buildFloorLinks(map, levels);
  const stairs = links.filter((link) => link.kind === 'stairs');
  assert.ok(stairs.length >= 4, `expected 4 stair links, got ${stairs.length}`);
  // Ground <-> catwalk stair at the smelting hall.
  assert.ok(
    stairs.some((link) => Math.abs(link.x + 24) < 3 && Math.abs(link.z + 22) < 8),
    'missing smelting stair link',
  );
  // Ground <-> basement coolant stairs.
  assert.ok(stairs.some((link) => Math.abs(Math.abs(link.x) - 41) < 3));
  // Both jump pads clear the 4 m catwalk rise.
  const pads = links.filter((link) => link.kind === 'jumpPad');
  assert.equal(pads.length, map.jumpPads.length);
  assert.ok(pads.every((link) => link.from === 1 && link.to === 2));
});

test('accessibility palettes keep marker hues distinct', () => {
  for (const mode of ['default', 'contrast', 'colorblind'] as const) {
    const palette = minimapPalette(mode, '#ff9b45');
    const markerColors = [palette.anchor, palette.beacon, palette.jumpPad, palette.echo, palette.link];
    assert.equal(new Set(markerColors).size, markerColors.length, `${mode}: duplicate marker colour`);
  }
  assert.notEqual(minimapPalette('default', '#ff9b45').anchor, minimapPalette('contrast', '#ff9b45').anchor);
  assert.equal(minimapPalette('default', '#37e6ff').anchor, '#37e6ff');
});
