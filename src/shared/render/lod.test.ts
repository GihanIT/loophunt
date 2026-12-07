import assert from 'node:assert/strict';
import test from 'node:test';
import { selectLodIndex, validateLodThresholds } from './lod';

test('LOD selection uses ascending distance boundaries', () => {
  const t = [20, 45];
  assert.equal(selectLodIndex(0, t), 0);
  assert.equal(selectLodIndex(19.999, t), 0);
  assert.equal(selectLodIndex(20, t), 1);
  assert.equal(selectLodIndex(44.999, t), 1);
  assert.equal(selectLodIndex(45, t), 2);
  assert.equal(selectLodIndex(500, t), 2);
});

test('invalid distances fall back to LOD0', () => {
  assert.equal(selectLodIndex(-1, [10]), 0);
  assert.equal(selectLodIndex(Number.NaN, [10]), 0);
  assert.equal(selectLodIndex(Number.POSITIVE_INFINITY, [10]), 1);
});

test('LOD thresholds validate ascending order', () => {
  assert.deepEqual(validateLodThresholds([10, 20, 30]), []);
  assert.equal(validateLodThresholds([20, 10]).length, 1);
  assert.equal(validateLodThresholds([10, 10]).length, 1);
  assert.equal(validateLodThresholds([-1]).length, 1);
  assert.equal(validateLodThresholds([Number.NaN]).length, 1);
});
