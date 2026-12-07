import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_FEATURE_FLAGS,
  parseFeatureFlags,
  isFeatureEnabled,
  type FeatureFlags,
} from './features';

const allOff: FeatureFlags = { ...DEFAULT_FEATURE_FLAGS };

test('feature flags default to off', () => {
  const flags = parseFeatureFlags('');
  assert.deepEqual(flags, allOff);
  assert.equal(flags.newRenderer, false);
  assert.equal(flags.mapSchemaV2, false);
});

test('comma-separated features are enabled', () => {
  const flags = parseFeatureFlags('?features=newRenderer,lodSystem');
  assert.equal(flags.newRenderer, true);
  assert.equal(flags.lodSystem, true);
  assert.equal(flags.assetPipeline, false);
});

test('repeated feature parameters are supported', () => {
  const flags = parseFeatureFlags('?feature=minimap&feature=portalCulling');
  assert.equal(flags.minimap, true);
  assert.equal(flags.portalCulling, true);
});

test('all and none toggle every feature', () => {
  const all = parseFeatureFlags('?features=all');
  for (const value of Object.values(all)) assert.equal(value, true);
  const none = parseFeatureFlags('?features=all,none');
  for (const value of Object.values(none)) assert.equal(value, false);
});

test('disabled tokens override earlier enables', () => {
  const flags = parseFeatureFlags('?features=all,-minimap');
  assert.equal(flags.newRenderer, true);
  assert.equal(flags.minimap, false);
});

test('unknown flags are ignored', () => {
  const flags = parseFeatureFlags('?features=notAFlag,newRenderer');
  assert.equal(flags.newRenderer, true);
  assert.deepEqual(Object.keys(flags).sort(), Object.keys(allOff).sort());
});

test('isFeatureEnabled convenience helper works', () => {
  assert.equal(isFeatureEnabled('spatialBroadphase', '?features=spatialBroadphase'), true);
  assert.equal(isFeatureEnabled('spatialBroadphase', ''), false);
});
