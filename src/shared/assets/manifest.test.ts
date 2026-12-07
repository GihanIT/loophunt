import assert from 'node:assert/strict';
import test from 'node:test';
import { validateAssetManifest } from './manifest';

const validManifest = {
  version: 1,
  buildHash: 'm0-test',
  assets: [
    {
      id: 'prop.crate.01',
      kind: 'gltf',
      path: 'props/crate-01.glb',
      license: 'CC0-1.0',
      credit: 'original',
      hash: 'abc123',
      sizeBytes: 2048,
      lods: [
        { path: 'props/crate-01-lod1.glb', distance: 20 },
        { path: 'props/crate-01-lod2.glb', distance: 45 },
      ],
    },
    {
      id: 'tex.metal.01',
      kind: 'texture',
      path: 'textures/metal-01.ktx2',
      license: 'CC0-1.0',
    },
  ],
};

test('valid manifest passes and is normalised', () => {
  const result = validateAssetManifest(validManifest);
  assert.equal(result.ok, true);
  assert.equal(result.issues.length, 0);
  assert.equal(result.manifest?.assets.length, 2);
  assert.equal(result.manifest?.assets[0].lods?.length, 2);
});

test('empty manifest is valid', () => {
  const result = validateAssetManifest({ version: 1, buildHash: 'empty', assets: [] });
  assert.equal(result.ok, true);
  assert.equal(result.manifest?.assets.length, 0);
});

test('duplicate ids and paths are rejected', () => {
  const bad = {
    version: 1,
    buildHash: 'bad',
    assets: [
      { id: 'a', kind: 'texture', path: 'a.ktx2', license: 'CC0' },
      { id: 'a', kind: 'texture', path: 'a.ktx2', license: 'CC0' },
    ],
  };
  const result = validateAssetManifest(bad);
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((i) => i.code === 'DUPLICATE_ID'));
  assert.ok(result.issues.some((i) => i.code === 'DUPLICATE_PATH'));
});

test('unsafe paths are rejected', () => {
  for (const path of ['../secret.glb', '/abs/model.glb', 'C:/model.glb', 'a\\b.glb', 'a//b.glb']) {
    const result = validateAssetManifest({
      version: 1,
      buildHash: 'bad',
      assets: [{ id: 'x', kind: 'gltf', path, license: 'CC0' }],
    });
    assert.equal(result.ok, false, path);
    assert.ok(result.issues.some((i) => i.code === 'BAD_PATH'), path);
  }
});

test('wrong extensions are rejected', () => {
  const result = validateAssetManifest({
    version: 1,
    buildHash: 'bad',
    assets: [{ id: 'x', kind: 'texture', path: 'textures/model.glb', license: 'CC0' }],
  });
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((i) => i.code === 'BAD_EXTENSION'));
});

test('missing license, bad version and bad build hash are rejected', () => {
  const result = validateAssetManifest({
    version: 0,
    buildHash: '',
    assets: [{ id: 'x', kind: 'gltf', path: 'model.glb' }],
  });
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((i) => i.code === 'BAD_VERSION'));
  assert.ok(result.issues.some((i) => i.code === 'BAD_BUILD_HASH'));
  assert.ok(result.issues.some((i) => i.code === 'BAD_LICENSE'));
});

test('unknown kinds are rejected', () => {
  const result = validateAssetManifest({
    version: 1,
    buildHash: 'bad',
    assets: [{ id: 'x', kind: 'model', path: 'model.glb', license: 'CC0' }],
  });
  assert.equal(result.ok, false);
  assert.ok(result.issues.some((i) => i.code === 'BAD_KIND'));
});
