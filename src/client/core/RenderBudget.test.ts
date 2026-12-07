import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { checkRenderBudget, estimateSceneTextureMemory, RENDER_BUDGETS } from './RenderBudget';

test('render budget reports every exceeded metric', () => {
  const budget = RENDER_BUDGETS.low;
  const clean = checkRenderBudget(
    {
      calls: budget.maxDrawCalls,
      triangles: budget.maxTriangles,
      textures: budget.maxTextures,
      textureBytes: budget.maxTextureBytes,
      geometries: budget.maxGeometries,
    },
    budget,
  );
  assert.deepEqual(clean, []);

  const violations = checkRenderBudget(
    {
      calls: budget.maxDrawCalls + 1,
      triangles: budget.maxTriangles + 1,
      textures: budget.maxTextures + 1,
      textureBytes: budget.maxTextureBytes + 1,
      geometries: budget.maxGeometries + 1,
    },
    budget,
  );
  assert.deepEqual(
    violations.map((v) => v.metric),
    ['maxDrawCalls', 'maxTriangles', 'maxTextures', 'maxTextureBytes', 'maxGeometries'],
  );
});

test('scene texture memory estimate deduplicates textures', () => {
  const texture = new THREE.Texture();
  texture.image = { width: 128, height: 64 };

  const material = new THREE.MeshBasicMaterial({ map: texture });
  const meshA = new THREE.Mesh(new THREE.BoxGeometry(), material);
  const meshB = new THREE.Mesh(new THREE.BoxGeometry(), material);
  const scene = new THREE.Group();
  scene.add(meshA, meshB);

  const estimate = estimateSceneTextureMemory(scene);
  assert.equal(estimate.textureCount, 1);
  assert.equal(estimate.bytes, Math.round(128 * 64 * 4 * 1.333));
});

test('scene texture memory estimate handles empty scenes', () => {
  const estimate = estimateSceneTextureMemory(new THREE.Group());
  assert.equal(estimate.textureCount, 0);
  assert.equal(estimate.bytes, 0);
});
