import * as THREE from 'three';
import { WEAPONS, type WeaponId } from '@shared/config/weapons';
import { clamp } from '@shared/constants';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeGlowTexture } from '../world/Materials';

interface WeaponModel {
  id: WeaponId;
  group: THREE.Group;
  muzzle: THREE.Object3D;
  flash: THREE.Sprite;
  flashCone: THREE.Mesh;
  chargeParts: THREE.Mesh[];
  chargeGlow: THREE.Sprite;
  mag?: THREE.Object3D;
  pump?: THREE.Object3D;
  bolt?: THREE.Object3D;
  slide?: THREE.Object3D;
  cell?: THREE.Object3D;
  boltBase?: THREE.Vector3;
  slideBase?: THREE.Vector3;
  cellBase?: THREE.Vector3;
  basePos: THREE.Vector3;
  flashTint: THREE.Color;
}

export interface ViewModelUpdate {
  lookX: number;
  lookY: number;
  moveSpeed: number;
  grounded: boolean;
  crouching: boolean;
  charging: boolean;
  chargeProgress: number;
  reloading: boolean;
  reloadProgress: number;
  sprinting: boolean;
}

const STEEL = 0x2a333d;
const DARK = 0x0d1217;
const GRIP = 0x141a20;

export class ViewModel {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(47, 1, 0.01, 5);
  readonly group = new THREE.Group();

  private models = new Map<WeaponId, WeaponModel>();
  private current: WeaponModel | null = null;
  private switchT = 1;
  private swayX = 0;
  private swayY = 0;
  private recoil = 0;
  private recoilVel = 0;
  private bob = 0;
  private muzzleTimer = 0;
  private reloadTimer = 0;
  private reloadDuration = 0;
  private chargePulse = 0;
  private actionKick = 0;
  private glowTex = makeGlowTexture(64);
  private disposables: { dispose: () => void }[] = [];

  constructor(settings?: { fov?: number }) {
    this.camera.fov = Math.min(60, settings?.fov ?? 55);
    this.camera.position.set(0, 0, 0);
    this.camera.rotation.set(0, 0, 0);
    this.scene.add(this.group);

    const hemi = new THREE.HemisphereLight(0xbcd8ee, 0x0a0d11, 1.9);
    this.scene.add(hemi);
    const key = new THREE.DirectionalLight(0xd6edff, 3.7);
    key.position.set(0.7, 1.4, 1.0);
    this.scene.add(key);
    const rim = new THREE.PointLight(0x37c8ff, 7, 3, 1.8);
    rim.position.set(-0.6, 0.35, 0.3);
    this.scene.add(rim);
    const fill = new THREE.PointLight(0x6f9fcf, 0.9, 2.2, 2);
    fill.position.set(0.6, -0.45, -0.5);
    this.scene.add(fill);

    this.buildAll();
  }

  private track<T extends { dispose: () => void }>(o: T): T {
    this.disposables.push(o);
    return o;
  }

  /**
   * Merge static gun/arm parts by material while preserving animated parts
   * (magazine, pump, bolt, slide, cell, emissive charge pieces). This cuts the
   * viewmodel from ~25 draw calls to a handful without changing its silhouette.
   */
  private mergeStaticWeaponParts(group: THREE.Group, dynamic: Set<THREE.Object3D>): void {
    const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
    for (const child of [...group.children]) {
      if (!(child instanceof THREE.Mesh) || dynamic.has(child)) continue;
      if (Array.isArray(child.material)) continue;
      child.updateMatrix();
      const geometry = child.geometry.clone();
      geometry.applyMatrix4(child.matrix);
      const list = byMaterial.get(child.material);
      if (list) list.push(geometry);
      else byMaterial.set(child.material, [geometry]);
      group.remove(child);
    }
    for (const [material, geometries] of byMaterial) {
      const merged = mergeGeometries(geometries, false);
      for (const geometry of geometries) geometry.dispose();
      if (!merged) continue;
      this.track(merged);
      group.add(new THREE.Mesh(merged, material));
    }
  }

  private mats(): {
    steel: THREE.MeshStandardMaterial;
    dark: THREE.MeshStandardMaterial;
    grip: THREE.MeshStandardMaterial;
    white: THREE.MeshStandardMaterial;
    orange: THREE.MeshStandardMaterial;
    cloth: THREE.MeshStandardMaterial;
  } {
    return {
      steel: this.track(new THREE.MeshStandardMaterial({ color: 0x4a5b6c, metalness: 0.58, roughness: 0.36 })),
      dark: this.track(new THREE.MeshStandardMaterial({ color: 0x1c2732, metalness: 0.5, roughness: 0.46 })),
      grip: this.track(new THREE.MeshStandardMaterial({ color: 0x171d23, metalness: 0.2, roughness: 0.82 })),
      white: this.track(new THREE.MeshStandardMaterial({ color: 0xc7d9e6, metalness: 0.4, roughness: 0.32 })),
      orange: this.track(new THREE.MeshStandardMaterial({ color: 0xff7a2a, emissive: 0xff5a12, emissiveIntensity: 1.2, roughness: 0.4 })),
      cloth: this.track(new THREE.MeshStandardMaterial({ color: 0x141a21, roughness: 0.95, metalness: 0.05 })),
    };
  }

  private box(
    parent: THREE.Object3D,
    mat: THREE.Material,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): THREE.Mesh {
    const geo = this.track(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    parent.add(mesh);
    return mesh;
  }

  private cyl(
    parent: THREE.Object3D,
    mat: THREE.Material,
    rTop: number,
    rBottom: number,
    h: number,
    x: number,
    y: number,
    z: number,
    rx = Math.PI / 2,
    seg = 14,
  ): THREE.Mesh {
    const geo = this.track(new THREE.CylinderGeometry(rTop, rBottom, h, seg));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.x = rx;
    parent.add(mesh);
    return mesh;
  }

  private accentMat(id: WeaponId): THREE.MeshStandardMaterial {
    return this.track(
      new THREE.MeshStandardMaterial({
        color: 0x05070a,
        emissive: WEAPONS[id].color,
        emissiveIntensity: 2.6,
        metalness: 0.2,
        roughness: 0.4,
        toneMapped: false,
      }),
    );
  }

  private arms(g: THREE.Group, mats: ReturnType<ViewModel['mats']>): void {
    // Sleeved forearms leading to gloved hands; low-poly but readable at FPS distance.
    this.cyl(g, mats.cloth, 0.055, 0.075, 0.42, 0.13, -0.23, 0.08, 1.28, 8);
    this.cyl(g, mats.cloth, 0.05, 0.07, 0.38, -0.14, -0.22, -0.08, 1.2, 8);
    this.box(g, mats.dark, 0.11, 0.06, 0.12, 0.13, -0.05, 0.09, 0.2, 0.1, 0.1);
    this.box(g, mats.cloth, 0.085, 0.09, 0.14, 0.015, -0.105, 0.145, 0.25, 0.1, 0.0);
    this.box(g, mats.dark, 0.07, 0.07, 0.055, 0.02, -0.085, 0.075);
    this.box(g, mats.cloth, 0.08, 0.075, 0.12, -0.015, -0.1, -0.18, 0.2, -0.15, 0.05);
    this.box(g, mats.dark, 0.06, 0.05, 0.09, -0.13, -0.02, -0.16, 0.15, -0.1, -0.1);
  }

  private makeMuzzle(parent: THREE.Object3D, id: WeaponId, x: number, y: number, z: number): {
    muzzle: THREE.Object3D;
    flash: THREE.Sprite;
    flashCone: THREE.Mesh;
    chargeGlow: THREE.Sprite;
  } {
    const muzzle = new THREE.Object3D();
    muzzle.position.set(x, y, z);
    parent.add(muzzle);
    const cfg = WEAPONS[id];
    const flashMat = this.track(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: cfg.glow,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
    );
    const flash = new THREE.Sprite(flashMat);
    flash.scale.setScalar(cfg.muzzleScale * 0.34);
    flash.visible = false;
    muzzle.add(flash);

    const coneGeo = this.track(new THREE.ConeGeometry(0.04, 0.16, 8, 1, true));
    const coneMat = this.track(
      new THREE.MeshBasicMaterial({
        color: cfg.glow,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const cone = new THREE.Mesh(coneGeo, coneMat);
    cone.rotation.x = -Math.PI / 2;
    cone.position.z = -0.08;
    cone.visible = false;
    muzzle.add(cone);

    const chargeMat = this.track(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: cfg.glow,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const chargeGlow = new THREE.Sprite(chargeMat);
    chargeGlow.scale.setScalar(0.22);
    muzzle.add(chargeGlow);

    return { muzzle, flash, flashCone: cone, chargeGlow };
  }

  private buildAll(): void {
    (Object.keys(WEAPONS) as WeaponId[]).forEach((id) => this.buildWeapon(id));
    this.setWeapon('pulse', true);
  }

  private buildWeapon(id: WeaponId): void {
    const mats = this.mats();
    const accent = this.accentMat(id);
    const g = new THREE.Group();
    g.visible = false;
    const cfg = WEAPONS[id];
    const chargeParts: THREE.Mesh[] = [];
    let mag: THREE.Object3D | undefined;
    let pump: THREE.Object3D | undefined;
    let bolt: THREE.Object3D | undefined;
    let slide: THREE.Object3D | undefined;
    let cell: THREE.Object3D | undefined;

    if (id === 'pulse') {
      this.box(g, mats.steel, 0.095, 0.115, 0.36, 0, 0.015, -0.14);
      this.box(g, mats.dark, 0.075, 0.04, 0.28, 0, 0.1, -0.2);
      this.box(g, mats.steel, 0.055, 0.045, 0.14, 0, 0.075, -0.4, 0, 0, 0);
      this.box(g, accent, 0.06, 0.055, 0.09, 0, -0.045, -0.2);
      this.cyl(g, mats.dark, 0.026, 0.03, 0.3, 0, 0.02, -0.46);
      this.cyl(g, mats.steel, 0.036, 0.036, 0.08, 0, 0.02, -0.6);
      this.box(g, mats.dark, 0.06, 0.03, 0.3, 0, 0.135, -0.22);
      this.box(g, mats.white, 0.015, 0.03, 0.05, 0, 0.15, -0.34);
      const magazine = this.box(g, mats.dark, 0.055, 0.15, 0.09, 0, -0.12, -0.02, 0.18, 0, 0);
      mag = magazine;
      this.box(g, mats.grip, 0.055, 0.12, 0.07, 0, -0.1, 0.1, -0.28, 0, 0);
      this.box(g, mats.steel, 0.07, 0.075, 0.14, 0, 0.01, 0.12);
      this.box(g, mats.dark, 0.09, 0.05, 0.1, 0, 0.055, 0.14);
      this.box(g, mats.white, 0.03, 0.012, 0.2, 0, 0.085, -0.22);
      bolt = this.box(g, mats.steel, 0.035, 0.03, 0.09, 0.055, 0.085, -0.06);
      this.box(g, mats.dark, 0.02, 0.05, 0.03, 0.06, 0.105, -0.02);
      this.box(g, mats.steel, 0.035, 0.025, 0.16, 0, -0.045, -0.34);
      for (let i = 0; i < 3; i++) {
        this.box(g, accent, 0.004, 0.05, 0.012, 0.052, -0.02 + i * 0.02, -0.3);
        chargeParts.push(this.box(g, accent, 0.004, 0.05, 0.012, -0.052, -0.02 + i * 0.02, -0.3));
        this.box(g, mats.dark, 0.01, 0.035, 0.02, 0.06, -0.01 + i * 0.02, -0.18 - i * 0.05);
      }
      this.arms(g, mats);
    } else if (id === 'reaper') {
      this.box(g, mats.dark, 0.105, 0.12, 0.28, 0, 0.005, -0.12, 0, 0, 0);
      this.box(g, mats.steel, 0.085, 0.06, 0.3, 0, 0.08, -0.16);
      this.box(g, accent, 0.07, 0.045, 0.08, 0, 0.02, -0.29);
      this.cyl(g, mats.steel, 0.03, 0.035, 0.18, 0, 0.015, -0.4);
      this.cyl(g, mats.dark, 0.045, 0.045, 0.08, 0, 0.015, -0.47);
      this.box(g, mats.steel, 0.03, 0.09, 0.045, 0.065, 0.0, -0.14, 0.1, 0, -0.15);
      this.box(g, mats.steel, 0.03, 0.09, 0.045, -0.065, 0.0, -0.14, 0.1, 0, 0.15);
      for (let i = 0; i < 4; i++) {
        chargeParts.push(this.box(g, accent, 0.06, 0.012, 0.02, 0, 0.11, -0.08 - i * 0.045));
      }
      const magazine = this.box(g, mats.dark, 0.06, 0.19, 0.085, 0, -0.14, 0.0, 0.32, 0.1, 0);
      mag = magazine;
      this.box(g, mats.dark, 0.055, 0.18, 0.08, 0.03, -0.13, -0.03, 0.35, 0.1, 0.25);
      this.box(g, mats.grip, 0.055, 0.11, 0.06, 0, -0.1, 0.1, -0.2, 0, 0);
      this.box(g, mats.steel, 0.06, 0.06, 0.12, 0, 0.0, 0.11);
      this.box(g, mats.white, 0.02, 0.012, 0.16, 0, 0.14, -0.14);
      slide = this.box(g, mats.steel, 0.052, 0.025, 0.2, 0.052, 0.09, -0.12);
      bolt = this.box(g, mats.dark, 0.02, 0.04, 0.035, 0.075, 0.07, -0.04);
      this.arms(g, mats);
    } else if (id === 'shotgun') {
      this.box(g, mats.steel, 0.15, 0.14, 0.34, 0, 0.01, -0.13);
      this.box(g, mats.dark, 0.12, 0.075, 0.26, 0, 0.115, -0.2);
      this.box(g, accent, 0.1, 0.055, 0.14, 0, -0.04, -0.24);
      this.cyl(g, mats.dark, 0.05, 0.055, 0.26, 0.028, 0.03, -0.47);
      this.cyl(g, mats.dark, 0.05, 0.055, 0.26, -0.028, 0.03, -0.47);
      this.cyl(g, mats.steel, 0.045, 0.05, 0.24, 0, -0.045, -0.47);
      this.cyl(g, mats.steel, 0.075, 0.08, 0.08, 0, 0.03, -0.62);
      this.box(g, mats.orange, 0.06, 0.04, 0.08, 0, 0.11, -0.38);
      const pumpModel = this.box(g, mats.dark, 0.11, 0.06, 0.16, 0, -0.045, -0.34);
      pump = pumpModel;
      const magazine = this.box(g, mats.dark, 0.075, 0.08, 0.12, 0, -0.09, 0.0, 0.15, 0, 0);
      mag = magazine;
      this.box(g, mats.grip, 0.06, 0.13, 0.075, 0, -0.11, 0.13, -0.28, 0, 0);
      this.box(g, mats.steel, 0.095, 0.075, 0.16, 0, 0.02, 0.15);
      this.box(g, mats.dark, 0.075, 0.055, 0.08, 0, 0.04, 0.22);
      this.box(g, mats.steel, 0.055, 0.03, 0.08, 0, -0.075, -0.12);
      this.box(g, mats.orange, 0.035, 0.025, 0.04, 0.05, 0.04, 0.02);
      for (let i = 0; i < 4; i++) {
        chargeParts.push(this.box(g, accent, 0.004, 0.05, 0.03, 0.078, 0.02, -0.08 - i * 0.05));
      }
      this.arms(g, mats);
    } else {
      // railgun
      this.box(g, mats.steel, 0.09, 0.105, 0.62, 0, 0.015, -0.18);
      this.box(g, mats.dark, 0.07, 0.04, 0.5, 0, 0.105, -0.27);
      this.cyl(g, mats.dark, 0.022, 0.028, 0.5, 0, 0.02, -0.66);
      this.cyl(g, mats.steel, 0.04, 0.045, 0.12, 0, 0.02, -0.86);
      this.cyl(g, mats.steel, 0.05, 0.05, 0.06, 0, 0.02, -0.75);
      const coilGeo = this.track(new THREE.TorusGeometry(0.048, 0.012, 6, 18));
      for (let i = 0; i < 4; i++) {
        const coilMat = this.track(
          new THREE.MeshStandardMaterial({
            color: 0x05070a,
            emissive: cfg.color,
            emissiveIntensity: 1.2,
            toneMapped: false,
          }),
        );
        const coil = new THREE.Mesh(coilGeo, coilMat);
        coil.position.set(0, 0.02, -0.42 - i * 0.09);
        coil.rotation.x = Math.PI / 2;
        g.add(coil);
        chargeParts.push(coil);
      }
      this.box(g, accent, 0.07, 0.05, 0.12, 0, -0.04, -0.32);
      this.cyl(g, mats.dark, 0.055, 0.055, 0.18, 0, 0.15, -0.24);
      this.cyl(g, mats.steel, 0.06, 0.06, 0.05, 0, 0.15, -0.33);
      this.cyl(g, mats.steel, 0.06, 0.06, 0.05, 0, 0.15, -0.15);
      const magazine = this.box(g, mats.dark, 0.07, 0.13, 0.1, 0, -0.1, -0.02, 0.12, 0, 0);
      mag = magazine;
      this.box(g, mats.grip, 0.055, 0.12, 0.07, 0, -0.09, 0.11, -0.25, 0, 0);
      this.box(g, mats.steel, 0.075, 0.08, 0.2, 0, 0.02, 0.18);
      this.box(g, mats.dark, 0.085, 0.05, 0.12, 0, 0.07, 0.15);
      this.box(g, mats.white, 0.02, 0.02, 0.3, 0.05, 0.045, -0.4);
      cell = this.box(g, mats.orange, 0.08, 0.09, 0.14, 0, -0.095, 0.02, 0.12, 0, 0);
      this.box(g, mats.dark, 0.055, 0.04, 0.18, 0.055, 0.055, -0.2);
      this.box(g, mats.steel, 0.03, 0.03, 0.24, -0.06, 0.05, -0.24);
      this.arms(g, mats);
    }

    const dynamic = new Set<THREE.Object3D>(chargeParts);
    for (const part of [mag, pump, bolt, slide, cell]) {
      if (part) dynamic.add(part);
    }
    this.mergeStaticWeaponParts(g, dynamic);

    const { muzzle, flash, flashCone, chargeGlow } = this.makeMuzzle(
      g,
      id,
      id === 'railgun' ? 0 : 0,
      id === 'railgun' ? 0.02 : id === 'shotgun' ? 0.03 : 0.02,
      id === 'railgun' ? -0.94 : id === 'shotgun' ? -0.7 : id === 'pulse' ? -0.64 : -0.52,
    );

    const model: WeaponModel = {
      id,
      group: g,
      muzzle,
      flash,
      flashCone,
      chargeParts,
      chargeGlow,
      mag,
      pump,
      bolt,
      slide,
      cell,
      boltBase: bolt?.position.clone(),
      slideBase: slide?.position.clone(),
      cellBase: cell?.position.clone(),
      basePos: new THREE.Vector3(0.35, -0.315, -0.83),
      flashTint: new THREE.Color(cfg.glow),
    };
    g.position.copy(model.basePos);
    g.scale.setScalar(0.78);
    g.rotation.set(0.03, -0.13, 0.012);
    this.group.add(g);
    this.models.set(id, model);
  }

  setWeapon(id: WeaponId, immediate = false): void {
    const next = this.models.get(id);
    if (!next) return;
    if (this.current === next) return;
    if (this.current) {
      this.current.group.visible = false;
      this.current.flash.visible = false;
      this.current.flashCone.visible = false;
      this.current.chargeGlow.material.opacity = 0;
    }
    this.current = next;
    next.group.visible = true;
    this.switchT = immediate ? 1 : 0;
    this.reloadTimer = 0;
    this.reloadDuration = 0;
  }

  get weaponId(): WeaponId | null {
    return this.current?.id ?? null;
  }

  triggerFire(): void {
    if (!this.current) return;
    this.recoilVel += 2.4;
    this.actionKick = 1;
    this.muzzleTimer = 0.055;
    const m = this.current;
    m.flash.visible = true;
    m.flashCone.visible = true;
    const s = 0.6 + Math.random() * 0.8;
    m.flash.scale.setScalar(WEAPONS[m.id].muzzleScale * 0.32 * s);
    (m.flash.material as THREE.SpriteMaterial).opacity = 0.95;
    (m.flashCone.material as THREE.MeshBasicMaterial).opacity = 0.9;
    m.flash.material.rotation = Math.random() * Math.PI * 2;
  }

  startReload(durationMs: number): void {
    this.reloadDuration = durationMs;
    this.reloadTimer = durationMs;
  }

  cancelReload(): void {
    this.reloadTimer = 0;
    this.reloadDuration = 0;
  }

  setCharging(charging: boolean): void {
    if (!charging) {
      this.chargePulse = 0;
      if (this.current) {
        this.current.chargeGlow.material.opacity = 0;
      }
    }
  }

  /** World-space muzzle position (transform from the overlay camera-space). */
  getMuzzleWorld(camera: THREE.Camera, out: THREE.Vector3): THREE.Vector3 {
    if (!this.current) return out.set(0, 0, 0);
    this.current.muzzle.getWorldPosition(out);
    camera.updateMatrixWorld();
    out.applyMatrix4(camera.matrixWorld);
    return out;
  }

  update(dt: number, upd: ViewModelUpdate): void {
    if (!this.current) return;
    const m = this.current;
    const cfg = WEAPONS[m.id];
    const now = performance.now();

    // switch animation
    if (this.switchT < 1) {
      this.switchT = Math.min(1, this.switchT + dt * 4.6);
    }
    // reload
    if (this.reloadTimer > 0) {
      this.reloadTimer = Math.max(0, this.reloadTimer - dt * 1000);
    }
    this.actionKick = Math.max(0, this.actionKick - dt * 13);
    if (m.bolt && m.boltBase) m.bolt.position.z = m.boltBase.z - this.actionKick * 0.055;
    if (m.slide && m.slideBase) m.slide.position.x = m.slideBase.x + this.actionKick * 0.035;

    // muzzle flash decay
    if (this.muzzleTimer > 0) {
      this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
      const k = this.muzzleTimer / 0.055;
      (m.flash.material as THREE.SpriteMaterial).opacity = k * 0.95;
      (m.flashCone.material as THREE.MeshBasicMaterial).opacity = k * 0.9;
      if (this.muzzleTimer <= 0) {
        m.flash.visible = false;
        m.flashCone.visible = false;
      }
    }

    // sway from mouse
    const targetSwayX = clamp(-upd.lookX * 0.0009, -0.05, 0.05);
    const targetSwayY = clamp(-upd.lookY * 0.0009, -0.04, 0.04);
    this.swayX += (targetSwayX - this.swayX) * Math.min(1, dt * 12);
    this.swayY += (targetSwayY - this.swayY) * Math.min(1, dt * 12);

    // bob
    const speedRatio = clamp(upd.moveSpeed / 9.1, 0, 1);
    if (upd.grounded && upd.moveSpeed > 0.8) this.bob += dt * (5 + speedRatio * 5);
    const bobX = Math.sin(this.bob) * 0.005 * speedRatio;
    const bobY = Math.abs(Math.cos(this.bob)) * 0.006 * speedRatio;
    const idle = Math.sin(now * 0.0014) * 0.0018;

    // recoil spring
    const spring = 190;
    const damp = 17;
    this.recoilVel += -this.recoil * spring * dt;
    this.recoilVel *= Math.exp(-damp * dt);
    this.recoil += this.recoilVel * dt;
    this.recoil = clamp(this.recoil, -0.1, 0.14);

    // reload pose
    let reloadDrop = 0;
    let reloadRot = 0;
    let reloadRoll = 0;
    if (this.reloadDuration > 0) {
      const p = 1 - this.reloadTimer / this.reloadDuration;
      const s = Math.sin(clamp(p, 0, 1) * Math.PI);
      reloadDrop = s * 0.18;
      reloadRot = s * 0.55;
      reloadRoll = s * -0.35;
      if (m.mag) m.mag.position.z = 0.02 + s * 0.16;
      if (m.pump) m.pump.position.z = -0.34 + Math.sin(p * Math.PI * 2) * 0.05;
      if (m.cell && m.cellBase) m.cell.position.z = m.cellBase.z + s * 0.16;
    } else {
      if (m.mag) m.mag.position.z = 0.02;
      if (m.pump) m.pump.position.z = -0.34;
      if (m.cell && m.cellBase) m.cell.position.z = m.cellBase.z;
    }

    // switch pose
    const switchDrop = (1 - this.switchT) * 0.34;
    const switchRot = (1 - this.switchT) * 0.7;

    // charge visuals
    if (upd.charging) {
      this.chargePulse += dt * (12 + upd.chargeProgress * 22);
      const intensity = 0.9 + Math.sin(this.chargePulse) * 0.4 + upd.chargeProgress * 2.6;
      for (const part of m.chargeParts) {
        const mat = part.material as THREE.MeshStandardMaterial;
        if (mat.emissive) mat.emissiveIntensity = intensity;
        part.scale.setScalar(1 + upd.chargeProgress * 0.08);
      }
      m.chargeGlow.material.opacity = clamp(upd.chargeProgress, 0, 1) * 0.85;
      m.chargeGlow.scale.setScalar(0.12 + upd.chargeProgress * 0.22 + Math.sin(this.chargePulse) * 0.01);
    } else {
      for (const part of m.chargeParts) {
        const mat = part.material as THREE.MeshStandardMaterial;
        if (mat.emissive) mat.emissiveIntensity += (1.2 - mat.emissiveIntensity) * Math.min(1, dt * 8);
        part.scale.setScalar(1);
      }
      m.chargeGlow.material.opacity += (0 - m.chargeGlow.material.opacity) * Math.min(1, dt * 10);
    }

    const reloadBob = upd.reloading ? 0 : 0;
    const targetX = m.basePos.x + this.swayX + bobX;
    const targetY = m.basePos.y - this.swayY + bobY + idle - reloadDrop - switchDrop;
    const targetZ = m.basePos.z + this.recoil;
    m.group.position.x += (targetX - m.group.position.x) * Math.min(1, dt * 16);
    m.group.position.y += (targetY - m.group.position.y) * Math.min(1, dt * 16);
    m.group.position.z += (targetZ - m.group.position.z) * Math.min(1, dt * 22);
    m.group.rotation.x = 0.02 + this.recoil * 1.6 + reloadRot * 0.7 + switchRot + this.swayY * 0.5 + reloadBob;
    m.group.rotation.y = -0.05 - this.swayX * 1.2;
    m.group.rotation.z = 0.012 + this.swayX * 0.7 + reloadRoll;
    void cfg;
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        /* ignore */
      }
    }
    this.disposables = [];
    this.glowTex.dispose();
    this.scene.clear();
  }
}
