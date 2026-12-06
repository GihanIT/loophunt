import * as THREE from 'three';
import { MOVE, MOVE_FLAG, clamp } from '@shared/constants';
import { boxOverlapsCollider, movePlayer, type Collider } from '@shared/sim/collision';
import type { MapDefinition, JumpPad } from '@shared/maps/types';
import type { SettingsStore } from '../core/Settings';

export interface ControlInput {
  forward: boolean;
  back: boolean;
  left: boolean;
  right: boolean;
  jump: boolean;
  jumpPressed: boolean;
  crouch: boolean;
  sprint: boolean;
}

export class PlayerController {
  readonly pos = new THREE.Vector3(0, 0, 0);
  readonly vel = new THREE.Vector3(0, 0, 0);
  yaw = 0;
  pitch = 0;

  grounded = false;
  crouching = false;
  sprinting = false;
  moving = false;
  canMove = true;
  private colliders: Collider[] = [];
  private map: MapDefinition | null = null;
  private height: number = MOVE.height;
  private eyeHeight: number = MOVE.eyeHeight;
  private stepDistance = 0;
  private lastGroundedAt = 0;
  private jumpBufferedAt = -1;
  private elapsed = 0;

  // camera feel
  private bobTime = 0;
  private bobAmount = 0;
  private landingDip = 0;
  private landingVel = 0;
  private shake = 0;
  private strafeRoll = 0;
  private padCooldown = 0;
  private firingUntil = 0;

  onFootstep: (() => void) | null = null;
  onJump: (() => void) | null = null;
  onLand: ((impact: number) => void) | null = null;
  onJumpPad: ((pad: JumpPad) => void) | null = null;

  setMap(map: MapDefinition, colliders: Collider[]): void {
    this.map = map;
    this.colliders = colliders;
  }

  setPosition(x: number, y: number, z: number, yaw?: number): void {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    if (yaw !== undefined) this.yaw = yaw;
    this.crouching = false;
    this.height = MOVE.height;
    this.eyeHeight = MOVE.eyeHeight;
    this.grounded = false;
    this.bobAmount = 0;
    this.landingDip = 0;
    this.stepDistance = 0;
    this.firingUntil = 0;
  }

  applyLook(dx: number, dy: number, settings: SettingsStore): void {
    const sens = settings.lookSensitivity;
    this.yaw -= dx * sens;
    const invert = settings.value.invertY ? -1 : 1;
    this.pitch -= dy * sens * invert;
    this.pitch = clamp(this.pitch, -Math.PI / 2 + 0.02, Math.PI / 2 - 0.02);
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;
  }

  lookAt(x: number, y: number, z: number): void {
    const eyeY = this.pos.y + this.eyeHeight;
    const dx = x - this.pos.x;
    const dy = y - eyeY;
    const dz = z - this.pos.z;
    this.yaw = Math.atan2(-dx, -dz);
    this.pitch = clamp(Math.atan2(dy, Math.hypot(dx, dz)), -1.5, 1.5);
  }

  addShake(amount: number): void {
    this.shake = Math.min(1.5, this.shake + amount);
  }

  markFiring(now = performance.now()): void {
    this.firingUntil = Math.max(this.firingUntil, now + 120);
  }

  getFlags(): number {
    let flags = 0;
    if (this.moving) flags |= MOVE_FLAG.MOVING;
    if (this.sprinting) flags |= MOVE_FLAG.SPRINT;
    if (!this.grounded) flags |= MOVE_FLAG.AIR;
    if (this.crouching) flags |= MOVE_FLAG.CROUCH;
    if (performance.now() < this.firingUntil) flags |= MOVE_FLAG.FIRING;
    return flags;
  }

  get horizontalSpeed(): number {
    return Math.hypot(this.vel.x, this.vel.z);
  }

  update(dt: number, input: ControlInput, now: number): void {
    this.elapsed += dt;
    dt = Math.min(dt, 0.05);

    if (!this.canMove) {
      this.moving = false;
      this.sprinting = false;
      return;
    }

    // --- crouch
    if (input.crouch && !this.crouching) {
      this.crouching = true;
      this.height = MOVE.crouchHeight;
    } else if (!input.crouch && this.crouching) {
      // Only stand if there is headroom.
      let blocked = false;
      for (const c of this.colliders) {
        if (boxOverlapsCollider(this.pos.x, this.pos.y, this.pos.z, MOVE.radius, MOVE.height, c)) {
          blocked = true;
          break;
        }
      }
      if (!blocked) {
        this.crouching = false;
        this.height = MOVE.height;
      }
    }
    const targetEye = this.crouching ? MOVE.crouchEyeHeight : MOVE.eyeHeight;
    this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(1, dt * 12);

    // --- movement basis
    const cos = Math.cos(this.yaw);
    const sin = Math.sin(this.yaw);
    const fwdX = -sin;
    const fwdZ = -cos;
    const rightX = cos;
    const rightZ = -sin;
    let wishX = 0;
    let wishZ = 0;
    if (input.forward) {
      wishX += fwdX;
      wishZ += fwdZ;
    }
    if (input.back) {
      wishX -= fwdX;
      wishZ -= fwdZ;
    }
    if (input.right) {
      wishX += rightX;
      wishZ += rightZ;
    }
    if (input.left) {
      wishX -= rightX;
      wishZ -= rightZ;
    }
    const wishLen = Math.hypot(wishX, wishZ);
    if (wishLen > 0.001) {
      wishX /= wishLen;
      wishZ /= wishLen;
    }
    this.sprinting = input.sprint && wishLen > 0 && !this.crouching;
    let targetSpeed = this.crouching ? MOVE.crouchSpeed : this.sprinting ? MOVE.sprintSpeed : MOVE.walkSpeed;
    if (this.crouching) targetSpeed = MOVE.crouchSpeed;
    const wishSpeed = targetSpeed * (wishLen > 0.001 ? 1 : 0);

    // --- accelerate
    if (this.grounded) {
      const blend = 1 - Math.exp(-(wishLen > 0.001 ? 15 : 11) * dt);
      this.vel.x += (wishX * wishSpeed - this.vel.x) * blend;
      this.vel.z += (wishZ * wishSpeed - this.vel.z) * blend;
    } else {
      const blend = 1 - Math.exp(-3.2 * dt);
      this.vel.x += (wishX * Math.max(targetSpeed, 6) - this.vel.x) * blend * 0.55;
      this.vel.z += (wishZ * Math.max(targetSpeed, 6) - this.vel.z) * blend * 0.55;
      // preserve pad momentum but cap extreme horizontal speed
      const hs = Math.hypot(this.vel.x, this.vel.z);
      const cap = Math.max(MOVE.sprintSpeed, hs);
      if (hs > 18) {
        this.vel.x = (this.vel.x / hs) * 18;
        this.vel.z = (this.vel.z / hs) * 18;
      }
      void cap;
    }

    // --- jump
    if (this.grounded) this.lastGroundedAt = now;
    if (input.jumpPressed) this.jumpBufferedAt = now;
    const canJump = now - this.lastGroundedAt <= MOVE.coyoteMs;
    if (now - this.jumpBufferedAt <= MOVE.jumpBufferMs && canJump && this.jumpBufferedAt >= 0) {
      this.vel.y = MOVE.jumpVel;
      this.grounded = false;
      this.jumpBufferedAt = -1;
      this.lastGroundedAt = -1e9;
      this.onJump?.();
    }

    // --- gravity
    if (!this.grounded) {
      this.vel.y -= MOVE.gravity * dt;
      if (this.vel.y < -MOVE.maxFallSpeed) this.vel.y = -MOVE.maxFallSpeed;
    }
    this.moving = wishLen > 0.001;

    const wasGrounded = this.grounded;
    const fallSpeed = this.vel.y;

    const res = movePlayer({
      x: this.pos.x,
      y: this.pos.y,
      z: this.pos.z,
      vx: this.vel.x,
      vy: this.vel.y,
      vz: this.vel.z,
      dt,
      colliders: this.colliders,
      height: this.height,
      radius: MOVE.radius,
      stepHeight: MOVE.stepHeight,
    });
    this.pos.set(res.x, res.y, res.z);
    this.vel.set(res.vx, res.vy, res.vz);
    this.grounded = res.grounded;

    if (this.grounded && !wasGrounded && fallSpeed < -5.5) {
      const impact = Math.min(1, -fallSpeed / 22);
      this.landingVel -= impact * 0.9;
      this.onLand?.(impact);
    }
    if (this.grounded && this.vel.y < 0) this.vel.y = 0;

    // --- jump pads
    if (this.padCooldown > 0) this.padCooldown -= dt;
    if (this.map && this.grounded && this.padCooldown <= 0) {
      for (const pad of this.map.jumpPads) {
        if (Math.abs(this.pos.y - pad.y) > 0.8) continue;
        if (Math.hypot(this.pos.x - pad.x, this.pos.z - pad.z) > pad.radius) continue;
        this.vel.set(pad.vx, pad.vy, pad.vz);
        this.grounded = false;
        this.padCooldown = 0.5;
        this.bobAmount = 0;
        this.onJumpPad?.(pad);
        break;
      }
    }

    // --- footstep cadence
    if (this.grounded && this.horizontalSpeed > 1.2) {
      this.stepDistance += this.horizontalSpeed * dt;
      const stride = this.sprinting ? 2.9 : this.crouching ? 3.6 : 2.4;
      if (this.stepDistance >= stride) {
        this.stepDistance = 0;
        this.onFootstep?.();
      }
    } else {
      this.stepDistance = Math.min(this.stepDistance, 1.2);
    }

    // --- camera feel
    const speedRatio = clamp(this.horizontalSpeed / MOVE.sprintSpeed, 0, 1);
    if (this.grounded && this.horizontalSpeed > 0.6) {
      this.bobTime += dt * (5.5 + speedRatio * 5.5);
      this.bobAmount += ((this.crouching ? 0.35 : speedRatio) - this.bobAmount) * Math.min(1, dt * 6);
    } else {
      this.bobAmount += (0 - this.bobAmount) * Math.min(1, dt * 6);
    }
    this.landingVel += (-this.landingDip * 70 - this.landingVel * 12) * dt;
    this.landingDip += this.landingVel * dt;
    this.shake *= Math.exp(-dt * 6);
    const strafe = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    this.strafeRoll += (-strafe * 0.0055 - this.strafeRoll) * Math.min(1, dt * 8);
  }

  get eyeY(): number {
    return this.pos.y + this.eyeHeight;
  }

  applyCamera(camera: THREE.Camera): void {
    const bobY = Math.sin(this.bobTime * 2) * 0.012 * this.bobAmount;
    const bobX = Math.cos(this.bobTime) * 0.008 * this.bobAmount;
    const shakeX = (Math.sin(this.elapsed * 97.1) + Math.sin(this.elapsed * 41.3) * 0.6) * this.shake * 0.004;
    const shakeY = (Math.cos(this.elapsed * 83.7) + Math.sin(this.elapsed * 57.1) * 0.6) * this.shake * 0.004;
    camera.position.set(
      this.pos.x + bobX + shakeX,
      this.pos.y + this.eyeHeight + bobY + this.landingDip * 0.25 + shakeY,
      this.pos.z,
    );
    camera.rotation.set(
      this.pitch + shakeY * 0.03,
      this.yaw + shakeX * 0.03,
      this.strafeRoll + Math.sin(this.bobTime) * 0.0025 * this.bobAmount,
      'YXZ',
    );
  }

  get eyePoint(): { x: number; y: number; z: number } {
    return { x: this.pos.x, y: this.pos.y + this.eyeHeight, z: this.pos.z };
  }
}
