import * as THREE from 'three';
import { WEAPONS, type WeaponId } from '@shared/config/weapons';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

interface CachedWorldWeapon {
  dark: THREE.BufferGeometry;
  glow: THREE.BufferGeometry;
  darkMat: THREE.MeshStandardMaterial;
  glowMat: THREE.MeshBasicMaterial;
}

const cache = new Map<WeaponId, CachedWorldWeapon>();

function box(
  parent: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rx = 0,
  ry = 0,
  rz = 0,
): void {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  parent.push(g);
}

function cyl(
  parent: THREE.BufferGeometry[],
  x: number,
  y: number,
  z: number,
  rTop: number,
  rBottom: number,
  h: number,
  rx = Math.PI / 2,
  rz = 0,
  seg = 10,
): void {
  const g = new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1);
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  parent.push(g);
}

function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error('world weapon geometry merge failed');
  return merged;
}

function build(id: WeaponId): CachedWorldWeapon {
  const dark: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];

  if (id === 'pulse') {
    box(dark, 0, 0.02, -0.16, 0.09, 0.11, 0.34);
    box(dark, 0, 0.1, -0.2, 0.07, 0.04, 0.26);
    box(dark, 0, 0.07, -0.4, 0.05, 0.045, 0.14);
    cyl(dark, 0, 0.02, -0.48, 0.026, 0.03, 0.3);
    cyl(dark, 0, 0.02, -0.64, 0.036, 0.036, 0.08);
    box(dark, 0, -0.11, 0.02, 0.055, 0.15, 0.09, 0.18);
    box(dark, 0, -0.1, 0.11, 0.055, 0.12, 0.07, -0.28);
    box(dark, 0, 0.02, 0.12, 0.07, 0.075, 0.14);
    box(glow, 0, -0.04, -0.2, 0.06, 0.055, 0.09);
    for (let i = 0; i < 3; i++) {
      box(glow, 0.052, -0.02 + i * 0.02, -0.32, 0.005, 0.05, 0.012);
      box(glow, -0.052, -0.02 + i * 0.02, -0.32, 0.005, 0.05, 0.012);
    }
    box(glow, 0, 0.085, -0.23, 0.03, 0.01, 0.2);
  } else if (id === 'reaper') {
    box(dark, 0, 0.01, -0.12, 0.1, 0.12, 0.28);
    box(dark, 0, 0.08, -0.16, 0.08, 0.06, 0.3);
    box(dark, 0, 0.02, -0.31, 0.07, 0.045, 0.08);
    cyl(dark, 0, 0.015, -0.42, 0.03, 0.035, 0.18);
    cyl(dark, 0, 0.015, -0.51, 0.045, 0.045, 0.08);
    box(dark, 0.065, 0, -0.14, 0.03, 0.09, 0.045, 0.1, 0, -0.15);
    box(dark, -0.065, 0, -0.14, 0.03, 0.09, 0.045, 0.1, 0, 0.15);
    box(dark, 0, -0.14, 0.0, 0.06, 0.19, 0.085, 0.32, 0.1);
    box(dark, 0, -0.1, 0.1, 0.055, 0.11, 0.06, -0.2);
    for (let i = 0; i < 4; i++) box(glow, 0, 0.115, -0.08 - i * 0.045, 0.06, 0.012, 0.02);
    box(glow, 0, -0.03, -0.29, 0.05, 0.04, 0.06);
  } else if (id === 'shotgun') {
    box(dark, 0, 0.01, -0.13, 0.15, 0.14, 0.34);
    box(dark, 0, 0.115, -0.2, 0.12, 0.075, 0.26);
    cyl(dark, 0.032, 0.03, -0.47, 0.05, 0.055, 0.26);
    cyl(dark, -0.032, 0.03, -0.47, 0.05, 0.055, 0.26);
    cyl(dark, 0, -0.045, -0.47, 0.045, 0.05, 0.24);
    cyl(dark, 0, 0.03, -0.62, 0.075, 0.08, 0.08);
    box(dark, 0, -0.045, -0.34, 0.11, 0.06, 0.16);
    box(dark, 0, -0.09, 0.0, 0.075, 0.08, 0.12, 0.15);
    box(dark, 0, -0.11, 0.13, 0.06, 0.13, 0.075, -0.28);
    box(dark, 0, 0.02, 0.15, 0.095, 0.075, 0.16);
    for (let i = 0; i < 4; i++) box(glow, 0.078, 0.02, -0.08 - i * 0.05, 0.005, 0.05, 0.03);
    box(glow, 0.05, -0.045, -0.34, 0.04, 0.035, 0.12);
  } else {
    box(dark, 0, 0.015, -0.18, 0.09, 0.105, 0.62);
    box(dark, 0, 0.105, -0.27, 0.07, 0.04, 0.5);
    cyl(dark, 0, 0.02, -0.66, 0.022, 0.028, 0.5);
    cyl(dark, 0, 0.02, -0.86, 0.04, 0.045, 0.12);
    cyl(dark, 0, 0.02, -0.75, 0.05, 0.05, 0.06);
    for (let i = 0; i < 4; i++) {
      const ring = new THREE.TorusGeometry(0.048, 0.012, 6, 16);
      ring.rotateX(Math.PI / 2);
      ring.translate(0, 0.02, -0.42 - i * 0.09);
      glow.push(ring);
    }
    box(dark, 0, -0.04, -0.32, 0.07, 0.05, 0.12);
    cyl(dark, 0, 0.15, -0.24, 0.055, 0.055, 0.18);
    cyl(dark, 0, 0.15, -0.33, 0.06, 0.06, 0.05);
    cyl(dark, 0, 0.15, -0.15, 0.06, 0.06, 0.05);
    box(dark, 0, -0.1, -0.02, 0.07, 0.13, 0.1, 0.12);
    box(dark, 0, -0.09, 0.11, 0.055, 0.12, 0.07, -0.25);
    box(dark, 0, 0.02, 0.18, 0.075, 0.08, 0.2);
    box(glow, 0, 0.115, -0.27, 0.03, 0.01, 0.26);
  }

  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x18212a,
    metalness: 0.62,
    roughness: 0.38,
  });
  const cfg = WEAPONS[id];
  const glowMat = new THREE.MeshBasicMaterial({
    color: cfg.color,
    toneMapped: false,
  });
  return { dark: merge(dark), glow: merge(glow), darkMat, glowMat };
}

/** A new third-person weapon group for one body. Geometries/materials are shared. */
export function createWorldWeapon(id: WeaponId): THREE.Group {
  let cached = cache.get(id);
  if (!cached) {
    cached = build(id);
    cache.set(id, cached);
  }
  const group = new THREE.Group();
  const dark = new THREE.Mesh(cached.dark, cached.darkMat);
  dark.castShadow = false;
  group.add(dark);
  const glow = new THREE.Mesh(cached.glow, cached.glowMat);
  group.add(glow);
  return group;
}
