import * as THREE from 'three';
import { MOVE_FLAG, clamp } from '@shared/constants';

/**
 * One visual pilot body, shared by live avatars and echoes.
 *
 * The live player and their replay must be indistinguishable: same geometry,
 * proportions, materials, colour, visibility and animation language. No echo-
 * only glows, trails, rings, labels or shaders live in this model.
 */
export interface PilotGeometry {
  torso: THREE.CapsuleGeometry;
  head: THREE.SphereGeometry;
  shoulder: THREE.BoxGeometry;
  hip: THREE.BoxGeometry;
  chest: THREE.BoxGeometry;
  arm: THREE.CapsuleGeometry;
  leg: THREE.CapsuleGeometry;
  boot: THREE.BoxGeometry;
  collar: THREE.BoxGeometry;
}

export function createPilotGeometry(): PilotGeometry {
  return {
    torso: new THREE.CapsuleGeometry(0.215, 0.44, 6, 12),
    head: new THREE.SphereGeometry(0.19, 18, 14),
    shoulder: new THREE.BoxGeometry(0.6, 0.13, 0.22),
    hip: new THREE.BoxGeometry(0.34, 0.12, 0.22),
    chest: new THREE.BoxGeometry(0.16, 0.24, 0.07),
    arm: new THREE.CapsuleGeometry(0.065, 0.4, 4, 8),
    leg: new THREE.CapsuleGeometry(0.088, 0.5, 4, 8),
    boot: new THREE.BoxGeometry(0.15, 0.1, 0.26),
    collar: new THREE.BoxGeometry(0.3, 0.06, 0.22),
  };
}

export function disposePilotGeometry(geo: PilotGeometry): void {
  for (const g of Object.values(geo)) g.dispose();
}

export class PilotModel {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly head: THREE.Mesh;
  readonly armL: THREE.Group;
  readonly armR: THREE.Group;
  readonly legL: THREE.Group;
  readonly legR: THREE.Group;
  readonly trimMat: THREE.MeshStandardMaterial;
  readonly suitMat: THREE.MeshStandardMaterial;
  readonly headMat: THREE.MeshStandardMaterial;

  private walkPhase = 0;
  private crouchK = 1;

  constructor(geo: PilotGeometry, color: string) {
    const c = new THREE.Color(color);
    this.suitMat = new THREE.MeshStandardMaterial({
      color: 0x202b36,
      metalness: 0.42,
      roughness: 0.46,
      transparent: false,
      opacity: 1,
    });
    this.headMat = new THREE.MeshStandardMaterial({
      color: 0x2b3744,
      metalness: 0.18,
      roughness: 0.56,
      transparent: false,
      opacity: 1,
    });
    this.trimMat = new THREE.MeshStandardMaterial({
      color: c.clone().multiplyScalar(0.5),
      emissive: c.clone(),
      emissiveIntensity: 1.05,
      metalness: 0.38,
      roughness: 0.34,
      transparent: false,
      opacity: 1,
    });

    this.group.add(this.body);

    const torso = new THREE.Mesh(geo.torso, this.suitMat);
    torso.position.y = 1.06;
    this.body.add(torso);
    this.head = new THREE.Mesh(geo.head, this.headMat);
    this.head.position.y = 1.62;
    this.body.add(this.head);
    const shoulders = new THREE.Mesh(geo.shoulder, this.suitMat);
    shoulders.position.y = 1.34;
    this.body.add(shoulders);
    const hips = new THREE.Mesh(geo.hip, this.suitMat);
    hips.position.y = 0.84;
    this.body.add(hips);
    const chest = new THREE.Mesh(geo.chest, this.trimMat);
    chest.position.set(0, 1.1, -0.205);
    this.body.add(chest);
    const collar = new THREE.Mesh(geo.collar, this.trimMat);
    collar.position.y = 1.44;
    this.body.add(collar);

    this.armL = new THREE.Group();
    this.armL.position.set(-0.33, 1.34, 0);
    this.armL.rotation.z = 0.1;
    const armLMesh = new THREE.Mesh(geo.arm, this.suitMat);
    armLMesh.position.y = -0.27;
    this.armL.add(armLMesh);
    this.body.add(this.armL);

    this.armR = new THREE.Group();
    this.armR.position.set(0.33, 1.34, 0);
    this.armR.rotation.z = -0.1;
    const armRMesh = new THREE.Mesh(geo.arm, this.suitMat);
    armRMesh.position.y = -0.27;
    this.armR.add(armRMesh);
    this.body.add(this.armR);

    this.legL = new THREE.Group();
    this.legL.position.set(-0.13, 0.82, 0);
    const legLMesh = new THREE.Mesh(geo.leg, this.suitMat);
    legLMesh.position.y = -0.33;
    this.legL.add(legLMesh);
    const bootL = new THREE.Mesh(geo.boot, this.suitMat);
    bootL.position.set(0, -0.67, -0.04);
    this.legL.add(bootL);
    this.body.add(this.legL);

    this.legR = new THREE.Group();
    this.legR.position.set(0.13, 0.82, 0);
    const legRMesh = new THREE.Mesh(geo.leg, this.suitMat);
    legRMesh.position.y = -0.33;
    this.legR.add(legRMesh);
    const bootR = new THREE.Mesh(geo.boot, this.suitMat);
    bootR.position.set(0, -0.67, -0.04);
    this.legR.add(bootR);
    this.body.add(this.legR);
  }

  setColor(color: string): void {
    const c = new THREE.Color(color);
    this.trimMat.color.copy(c).multiplyScalar(0.5);
    this.trimMat.emissive.copy(c);
  }

  /**
   * Apply the same movement language to a live avatar or an echo.
   * `walkPhase` lets echo playback derive the phase deterministically.
   */
  animate(dt: number, speed: number, flags: number, walkPhase?: number): void {
    const crouched = (flags & MOVE_FLAG.CROUCH) !== 0;
    const airborne = (flags & MOVE_FLAG.AIR) !== 0;
    const firing = (flags & MOVE_FLAG.FIRING) !== 0;
    const targetK = crouched ? 0.78 : 1;
    this.crouchK += (targetK - this.crouchK) * Math.min(1, dt * 10);
    this.body.scale.y = this.crouchK;

    if (walkPhase === undefined) {
      this.walkPhase += dt * (2.2 + Math.min(speed, 10) * 1.7);
    } else {
      this.walkPhase = walkPhase;
    }

    const speedK = clamp(speed / 7, 0, 1.2);
    if (airborne) {
      this.legL.rotation.x = 0.34;
      this.legR.rotation.x = -0.2;
      this.armL.rotation.x = -0.18;
      this.armR.rotation.x = -0.18;
    } else {
      const swing = Math.sin(this.walkPhase) * 0.55 * speedK;
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      this.armL.rotation.x = -swing * 0.7;
      this.armR.rotation.x = swing * 0.7;
    }
    if (firing) {
      // A small readable recoil/ready pose; both bodies share it.
      this.armL.rotation.x -= 0.16;
      this.armR.rotation.x -= 0.16;
    }

    this.body.position.y = Math.abs(Math.sin(this.walkPhase * 2)) * 0.02 * speedK;
    this.head.rotation.y = Math.sin(this.walkPhase * 0.5) * 0.12;
  }

  dispose(): void {
    this.suitMat.dispose();
    this.headMat.dispose();
    this.trimMat.dispose();
  }
}
