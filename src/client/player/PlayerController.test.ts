import assert from 'node:assert/strict';
import test from 'node:test';
import { getMap, getMapColliders } from '@shared/maps';
import { PlayerController } from './PlayerController';

test('jump pads launch a grounded player with the configured velocity', () => {
  const map = getMap('orbital-rift');
  const colliders = getMapColliders('orbital-rift');
  const pad = map.jumpPads[0];
  const pc = new PlayerController();
  pc.setMap(map, colliders);
  pc.setPosition(pad.x, pad.y, pad.z, 0);
  let triggered = 0;
  pc.onJumpPad = () => {
    triggered++;
  };
  for (let i = 1; i <= 5; i++) {
    pc.update(
      1 / 60,
      { forward: false, back: false, left: false, right: false, jump: false, jumpPressed: false, crouch: false, sprint: false },
      i * 16.7,
    );
  }
  assert.equal(triggered, 1);
  assert.ok(pc.vel.y > 6, `expected vertical launch, got ${pc.vel.y}`);
  assert.ok(Math.abs(pc.vel.x - pad.vx) < 0.5 || Math.abs(pc.vel.z - pad.vz) < 0.5);
});

test('player cannot stand up inside a low ceiling until headroom exists', () => {
  const pc = new PlayerController();
  pc.setMap(getMap('cryo-vault'), getMapColliders('cryo-vault'));
  pc.setPosition(0, 0, 5.5, 0);
  const idle = { forward: false, back: false, left: false, right: false, jump: false, jumpPressed: false, crouch: true, sprint: false };
  pc.update(1 / 60, idle, 100);
  assert.equal(pc.crouching, true);
  // Standing in the open should succeed.
  pc.update(1 / 60, { ...idle, crouch: false }, 120);
  assert.equal(pc.crouching, false);
});
