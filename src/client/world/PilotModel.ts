import * as THREE from 'three';
import { MOVE_FLAG, clamp } from '@shared/constants';
import type { WeaponId } from '@shared/config/weapons';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createWorldWeapon } from './WorldWeapons';

/**
 * One visual pilot body, shared by live avatars and echoes.
 *
 * Live and replay bodies must remain indistinguishable: same geometry, same
 * materials, same colour trim, same animation inputs. No echo-only visuals live
 * in this model.
 *
 * The model is a low-poly armored rig with three geometry LODs. Limbs are
 * grouped for deterministic procedural animation; static armor detail is merged
 * into each limb/body mesh to keep draw calls low.
 */
export interface PilotGeometry {
  body: THREE.BufferGeometry[];
  helmet: THREE.BufferGeometry[];
  visor: THREE.BufferGeometry[];
  arm: THREE.BufferGeometry[];
  leg: THREE.BufferGeometry[];
  chestTrim: THREE.BufferGeometry[];
  /** Single-mesh distant impostor pose (one draw call). */
  farBody: THREE.BufferGeometry;
}

function box(
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

function cyl(
  x: number,
  y: number,
  z: number,
  rTop: number,
  rBottom: number,
  h: number,
  seg = 10,
  rx = 0,
  rz = 0,
): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  return g;
}

function sphere(x: number, y: number, z: number, r: number, seg = 12): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(r, seg, Math.max(6, Math.floor(seg * 0.75)));
  g.translate(x, y, z);
  return g;
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('pilot geometry merge failed');
  return merged;
}

function bodyLod(level: number): THREE.BufferGeometry {
  if (level === 2) {
    return merge([
      cyl(0, 1.12, 0, 0.2, 0.26, 0.5, 6),
      box(0, 0.9, 0, 0.34, 0.18, 0.24),
      box(0, 1.2, 0.2, 0.3, 0.28, 0.14),
      box(0, 1.46, 0, 0.3, 0.08, 0.2),
      box(0, 1.58, 0, 0.12, 0.12, 0.12),
    ]);
  }
  const parts: THREE.BufferGeometry[] = [
    cyl(0, 1.12, 0, level === 0 ? 0.22 : 0.21, level === 0 ? 0.27 : 0.26, 0.52, level === 0 ? 12 : 8),
    box(0, 1.22, -0.02, 0.44, 0.26, 0.28),
    box(0, 0.94, 0, 0.34, 0.16, 0.24),
    box(0, 0.84, 0, 0.38, 0.16, 0.26),
    box(0, 1.15, 0.22, 0.34, 0.36, 0.16),
    box(0, 1.46, 0, 0.34, 0.08, 0.24),
    box(0, 1.58, 0, 0.12, 0.12, 0.12),
  ];
  if (level === 0) {
    parts.push(
      box(0, 1.02, -0.15, 0.3, 0.08, 0.03),
      box(0, 0.92, -0.15, 0.3, 0.06, 0.03),
      box(-0.15, 0.88, -0.14, 0.08, 0.12, 0.05),
      box(0.15, 0.88, -0.14, 0.08, 0.12, 0.05),
      cyl(-0.1, 1.18, 0.31, 0.05, 0.05, 0.26, 8),
      cyl(0.1, 1.18, 0.31, 0.05, 0.05, 0.26, 8),
      box(0, 1.44, 0.2, 0.26, 0.1, 0.08),
    );
  }
  return merge(parts);
}

function helmetLod(level: number): THREE.BufferGeometry {
  if (level === 2) {
    return merge([box(0, 0, 0, 0.36, 0.34, 0.34), box(0, -0.14, -0.08, 0.26, 0.1, 0.2)]);
  }
  const parts: THREE.BufferGeometry[] = [
    sphere(0, 0.02, 0, level === 0 ? 0.205 : 0.2, level === 0 ? 16 : 10),
    box(0, -0.1, -0.04, 0.26, 0.15, 0.25),
    box(0, 0.16, 0.03, 0.08, 0.08, 0.2),
  ];
  if (level === 0) {
    parts.push(
      cyl(-0.18, 0.0, 0, 0.055, 0.055, 0.08, 8, 0, Math.PI / 2),
      cyl(0.18, 0.0, 0, 0.055, 0.055, 0.08, 8, 0, Math.PI / 2),
      box(0, 0.11, -0.18, 0.2, 0.04, 0.03),
    );
  }
  return merge(parts);
}

function visorLod(level: number): THREE.BufferGeometry {
  if (level === 2) return merge([box(0, 0.0, -0.18, 0.2, 0.045, 0.035)]);
  return merge([
    box(0, 0.01, -0.185, 0.23, 0.055, 0.035),
    box(-0.1, 0.01, -0.16, 0.03, 0.045, 0.04),
    box(0.1, 0.01, -0.16, 0.03, 0.045, 0.04),
  ]);
}

function armLod(level: number): THREE.BufferGeometry {
  if (level === 2) {
    return merge([
      box(0, -0.02, 0, 0.16, 0.14, 0.2),
      cyl(0, -0.22, 0, 0.07, 0.075, 0.3, 6),
      box(0, -0.48, -0.01, 0.1, 0.12, 0.12),
    ]);
  }
  const parts: THREE.BufferGeometry[] = [
    box(0, -0.01, 0, level === 0 ? 0.18 : 0.17, 0.15, 0.22),
    cyl(0, -0.2, 0, 0.075, 0.075, 0.28, level === 0 ? 10 : 8),
    box(0, -0.34, 0, 0.11, 0.1, 0.13),
    cyl(0, -0.46, 0, 0.07, 0.07, 0.2, level === 0 ? 8 : 6),
    box(0, -0.6, -0.03, 0.09, 0.08, 0.12),
  ];
  if (level === 0) {
    parts.push(
      box(0.03, -0.23, -0.04, 0.03, 0.18, 0.03),
      box(0, -0.36, -0.07, 0.1, 0.06, 0.04),
      box(0, -0.64, -0.08, 0.08, 0.04, 0.06),
    );
  }
  return merge(parts);
}

function legLod(level: number): THREE.BufferGeometry {
  if (level === 2) {
    return merge([
      cyl(0, -0.22, 0, 0.085, 0.09, 0.38, 6),
      cyl(0, -0.58, 0, 0.075, 0.08, 0.36, 6),
      box(0, -0.8, -0.04, 0.15, 0.12, 0.26),
    ]);
  }
  const parts: THREE.BufferGeometry[] = [
    cyl(0, -0.22, 0, 0.09, 0.09, 0.38, level === 0 ? 10 : 8),
    box(0, -0.3, -0.07, 0.14, 0.18, 0.05),
    box(0, -0.43, -0.07, 0.12, 0.1, 0.04),
    cyl(0, -0.6, 0, 0.078, 0.082, 0.36, level === 0 ? 8 : 6),
    box(0, -0.8, -0.04, 0.15, 0.12, 0.28),
  ];
  if (level === 0) {
    parts.push(
      box(-0.06, -0.1, 0, 0.05, 0.16, 0.12),
      box(0.06, -0.1, 0, 0.05, 0.16, 0.12),
      box(0, -0.48, 0.04, 0.13, 0.08, 0.05),
    );
  }
  return merge(parts);
}

function chestTrimLod(level: number): THREE.BufferGeometry {
  if (level === 2) return merge([box(0, 1.25, -0.175, 0.18, 0.035, 0.02)]);
  return merge([
    box(0, 1.27, -0.175, 0.2, 0.04, 0.025),
    box(0, 1.12, -0.175, 0.12, 0.03, 0.02),
    box(-0.2, 1.32, -0.05, 0.04, 0.04, 0.18),
    box(0.2, 1.32, -0.05, 0.04, 0.04, 0.18),
    box(0, 0.9, -0.13, 0.18, 0.03, 0.02),
  ]);
}

function translated(geometry: THREE.BufferGeometry, x: number, y: number, z: number): THREE.BufferGeometry {
  const clone = geometry.clone();
  clone.translate(x, y, z);
  return clone;
}

export function createPilotGeometry(): PilotGeometry {
  const body2 = bodyLod(2);
  const helmet2 = helmetLod(2);
  const arm2 = armLod(2);
  const leg2 = legLod(2);
  const farBody = merge([
    body2.clone(),
    translated(helmet2, 0, 1.64, 0),
    translated(arm2, -0.33, 1.36, 0),
    translated(arm2, 0.33, 1.36, 0),
    translated(leg2, -0.14, 0.88, 0),
    translated(leg2, 0.14, 0.88, 0),
  ]);
  return {
    body: [bodyLod(0), bodyLod(1), body2],
    helmet: [helmetLod(0), helmetLod(1), helmet2],
    visor: [visorLod(0), visorLod(1), visorLod(2)],
    arm: [armLod(0), armLod(1), arm2],
    leg: [legLod(0), legLod(1), leg2],
    chestTrim: [chestTrimLod(0), chestTrimLod(1), chestTrimLod(2)],
    farBody,
  };
}

export function disposePilotGeometry(geo: PilotGeometry): void {
  for (const list of [geo.body, geo.helmet, geo.visor, geo.arm, geo.leg, geo.chestTrim]) {
    for (const g of list) g.dispose();
  }
  geo.farBody.dispose();
}

export class PilotModel {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly head = new THREE.Group();
  readonly armL = new THREE.Group();
  readonly armR = new THREE.Group();
  readonly legL = new THREE.Group();
  readonly legR = new THREE.Group();
  readonly weaponMount = new THREE.Group();
  readonly trimMat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
  readonly suitMat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
  readonly headMat: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;

  private readonly geo: PilotGeometry;
  private readonly bodyMesh: THREE.Mesh;
  private readonly helmetMesh: THREE.Mesh;
  private readonly visorMesh: THREE.Mesh;
  private readonly armMeshes: [THREE.Mesh, THREE.Mesh];
  private readonly legMeshes: [THREE.Mesh, THREE.Mesh];
  private readonly chestMesh: THREE.Mesh;
  private readonly farMesh: THREE.Mesh;
  private readonly weaponGroups = new Map<WeaponId, THREE.Group>();
  private currentWeapon: WeaponId | null = null;
  private lod = 0;
  private walkPhase = 0;
  private crouchK = 1;

  constructor(geo: PilotGeometry, color: string, cheap = false) {
    this.geo = geo;
    const c = new THREE.Color(color);
    this.suitMat = cheap
      ? new THREE.MeshLambertMaterial({ color: 0x1c2630 })
      : new THREE.MeshStandardMaterial({
          color: 0x1c2630,
          metalness: 0.48,
          roughness: 0.46,
          flatShading: false,
        });
    this.headMat = cheap
      ? new THREE.MeshLambertMaterial({ color: 0x2b3744 })
      : new THREE.MeshStandardMaterial({
          color: 0x2b3744,
          metalness: 0.3,
          roughness: 0.5,
        });
    this.trimMat = cheap
      ? new THREE.MeshLambertMaterial({
          color: c.clone().multiplyScalar(0.5),
          emissive: c.clone(),
          emissiveIntensity: 1.05,
        })
      : new THREE.MeshStandardMaterial({
          color: c.clone().multiplyScalar(0.5),
          emissive: c.clone(),
          emissiveIntensity: 1.05,
          metalness: 0.38,
          roughness: 0.32,
        });

    this.group.add(this.body);

    this.bodyMesh = new THREE.Mesh(geo.body[0], this.suitMat);
    this.body.add(this.bodyMesh);
    this.chestMesh = new THREE.Mesh(geo.chestTrim[0], this.trimMat);
    this.body.add(this.chestMesh);

    this.head.position.set(0, 1.64, 0);
    this.body.add(this.head);
    this.helmetMesh = new THREE.Mesh(geo.helmet[0], this.headMat);
    this.head.add(this.helmetMesh);
    this.visorMesh = new THREE.Mesh(geo.visor[0], this.trimMat);
    this.visorMesh.position.set(0, 0, 0);
    this.head.add(this.visorMesh);

    this.armL.position.set(-0.33, 1.36, 0);
    this.armL.rotation.z = 0.06;
    this.armR.position.set(0.33, 1.36, 0);
    this.armR.rotation.z = -0.06;
    const armLMesh = new THREE.Mesh(geo.arm[0], this.suitMat);
    const armRMesh = new THREE.Mesh(geo.arm[0], this.suitMat);
    this.armL.add(armLMesh);
    this.armR.add(armRMesh);
    this.body.add(this.armL, this.armR);
    this.armMeshes = [armLMesh, armRMesh];

    this.legL.position.set(-0.14, 0.88, 0);
    this.legR.position.set(0.14, 0.88, 0);
    const legLMesh = new THREE.Mesh(geo.leg[0], this.suitMat);
    const legRMesh = new THREE.Mesh(geo.leg[0], this.suitMat);
    this.legL.add(legLMesh);
    this.legR.add(legRMesh);
    this.body.add(this.legL, this.legR);
    this.legMeshes = [legLMesh, legRMesh];

    this.weaponMount.position.set(0.3, 1.12, -0.18);
    this.weaponMount.rotation.set(0.04, -0.06, 0);
    this.body.add(this.weaponMount);

    // One-draw distant impostor; hides the articulated rig at long range.
    this.farMesh = new THREE.Mesh(geo.farBody, this.suitMat);
    this.farMesh.visible = false;
    this.farMesh.castShadow = false;
    this.farMesh.receiveShadow = false;
    this.group.add(this.farMesh);

    for (const mesh of [this.bodyMesh, this.helmetMesh, this.visorMesh, ...this.armMeshes, ...this.legMeshes]) {
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    }
  }

  setColor(color: string): void {
    const c = new THREE.Color(color);
    this.trimMat.color.copy(c).multiplyScalar(0.5);
    this.trimMat.emissive.copy(c);
  }

  setLod(level: number): void {
    const index = level <= 0 ? 0 : level >= 2 ? 2 : 1;
    if (index === this.lod) return;
    this.lod = index;
    this.bodyMesh.geometry = this.geo.body[index];
    this.helmetMesh.geometry = this.geo.helmet[index];
    this.visorMesh.geometry = this.geo.visor[index];
    for (const mesh of this.armMeshes) mesh.geometry = this.geo.arm[index];
    for (const mesh of this.legMeshes) mesh.geometry = this.geo.leg[index];
    this.chestMesh.geometry = this.geo.chestTrim[index];
    this.chestMesh.visible = index < 2;
    this.body.visible = index < 2;
    this.farMesh.visible = index === 2;
  }

  setWeapon(id: WeaponId | null): void {
    if (id === this.currentWeapon) return;
    if (this.currentWeapon) {
      const current = this.weaponGroups.get(this.currentWeapon);
      if (current) current.visible = false;
    }
    this.currentWeapon = id;
    if (!id) return;
    let group = this.weaponGroups.get(id);
    if (!group) {
      group = createWorldWeapon(id);
      this.weaponGroups.set(id, group);
      this.weaponMount.add(group);
    }
    group.visible = true;
  }

  setDepthTest(depthTest: boolean): void {
    this.suitMat.depthTest = depthTest;
    this.headMat.depthTest = depthTest;
    this.trimMat.depthTest = depthTest;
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
      this.walkPhase += dt * (1.8 + Math.min(speed, 10) * 1.6);
    } else {
      this.walkPhase = walkPhase;
    }

    const speedK = clamp(speed / 7, 0, 1.2);
    const swing = Math.sin(this.walkPhase) * 0.58 * speedK;
    if (airborne) {
      this.legL.rotation.x = 0.38;
      this.legR.rotation.x = -0.24;
      this.armL.rotation.x = -0.22;
      this.armR.rotation.x = -0.3;
      this.armL.rotation.z = 0.12;
      this.armR.rotation.z = -0.12;
    } else {
      this.legL.rotation.x = swing;
      this.legR.rotation.x = -swing;
      this.armL.rotation.x = -swing * 0.7;
      this.armR.rotation.x = swing * 0.55;
      this.armL.rotation.z = 0.06;
      this.armR.rotation.z = -0.06;
    }

    if (firing) {
      this.armL.rotation.x -= 0.14;
      this.armR.rotation.x -= 0.26;
      this.weaponMount.rotation.x = 0.01;
    } else {
      this.weaponMount.rotation.x = 0.04;
    }

    const bob = Math.abs(Math.sin(this.walkPhase * 2)) * 0.018 * speedK;
    const breathe = Math.sin(this.walkPhase * 0.9) * 0.004 * (1 - speedK);
    this.body.position.y = bob + breathe;
    this.head.rotation.y = Math.sin(this.walkPhase * 0.5) * 0.08;
    this.head.rotation.x = airborne ? -0.08 : Math.sin(this.walkPhase * 0.35) * 0.02;
  }

  dispose(): void {
    this.suitMat.dispose();
    this.headMat.dispose();
    this.trimMat.dispose();
    this.weaponMount.clear();
    this.weaponGroups.clear();
  }
}
