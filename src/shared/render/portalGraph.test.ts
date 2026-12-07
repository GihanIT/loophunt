import assert from 'node:assert/strict';
import test from 'node:test';
import { PortalGraph } from './portalGraph';

const rooms = [{ id: 'hub' }, { id: 'north' }, { id: 'south' }, { id: 'basement' }];
const links = [
  { a: 'hub', b: 'north' },
  { a: 'hub', b: 'south' },
  { a: 'south', b: 'basement' },
];

test('portal graph traverses connected rooms by depth', () => {
  const graph = new PortalGraph(rooms, links);
  assert.deepEqual(graph.visibleRooms('hub', 0).sort(), ['hub']);
  assert.deepEqual(graph.visibleRooms('hub', 1).sort(), ['hub', 'north', 'south']);
  assert.deepEqual(graph.visibleRooms('hub', 2).sort(), ['basement', 'hub', 'north', 'south']);
});

test('portal graph ignores unknown and self links', () => {
  const graph = new PortalGraph(rooms, [
    { a: 'hub', b: 'missing' },
    { a: 'hub', b: 'hub' },
    { a: 'north', b: 'south' },
  ]);
  assert.deepEqual(graph.neighbors('hub'), []);
  assert.deepEqual(graph.neighbors('north'), ['south']);
});

test('connectivity and invalid starts are handled', () => {
  const graph = new PortalGraph(rooms, links);
  assert.equal(graph.connected('hub', 'basement'), true);
  assert.equal(graph.connected('north', 'missing'), false);
  assert.deepEqual(graph.visibleRooms('missing', 4), []);
  assert.deepEqual(graph.visibleRooms('hub', -1), []);
});
