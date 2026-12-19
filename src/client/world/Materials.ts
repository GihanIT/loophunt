import * as THREE from 'three';
import type { BlockStyle } from '@shared/maps/types';

interface SurfaceSpec {
  base: number;
  metalness: number;
  roughness: number;
  panel: number;
  line?: number;
  lineStrength?: number;
  tint?: number;
  grime?: number;
  stripes?: boolean;
  emissive?: number;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  flat?: boolean;
}

const SPECS: Record<Exclude<BlockStyle, never>, SurfaceSpec> = {
  floor: { base: 0x26313c, metalness: 0.42, roughness: 0.52, panel: 2.6, line: 0x506c81, lineStrength: 0.26, tint: 0.12 },
  floorAlt: { base: 0x2f3c49, metalness: 0.45, roughness: 0.46, panel: 2.0, line: 0x5c7b91, lineStrength: 0.32, tint: 0.14 },
  wall: { base: 0x303c48, metalness: 0.3, roughness: 0.62, panel: 2.4, line: 0x4b6377, lineStrength: 0.32, tint: 0.14 },
  wallPanel: { base: 0x384654, metalness: 0.36, roughness: 0.46, panel: 1.7, line: 0x617a90, lineStrength: 0.34, tint: 0.16 },
  darkMetal: { base: 0x1c2630, metalness: 0.6, roughness: 0.42, panel: 1.3, line: 0x3c5366, lineStrength: 0.32, tint: 0.14 },
  metal: { base: 0x445361, metalness: 0.52, roughness: 0.36, panel: 1.15, line: 0x7390a5, lineStrength: 0.28, tint: 0.14 },
  crate: { base: 0x4a4233, metalness: 0.28, roughness: 0.66, panel: 0.95, line: 0x8a6c42, lineStrength: 0.3, tint: 0.22 },
  glass: { base: 0x6ec4ff, metalness: 0.25, roughness: 0.06, panel: 99, transparent: true, opacity: 0.14, flat: true },
  grating: { base: 0x28323b, metalness: 0.6, roughness: 0.42, panel: 0.75, line: 0x566b7c, lineStrength: 0.42, tint: 0.1 },
  hazard: { base: 0x2a2a2a, metalness: 0.35, roughness: 0.6, panel: 1.4, stripes: true },
  ice: {
    base: 0xa9d8ee,
    metalness: 0.12,
    roughness: 0.22,
    panel: 1.7,
    line: 0x6fb9df,
    lineStrength: 0.25,
    tint: 0.2,
    emissive: 0x123a4d,
    emissiveIntensity: 0.28,
  },
  iceDark: {
    base: 0x4f7e99,
    metalness: 0.2,
    roughness: 0.32,
    panel: 2.0,
    line: 0x8fd3f2,
    lineStrength: 0.2,
    emissive: 0x0a2431,
    emissiveIntensity: 0.3,
  },
  white: { base: 0xb9cddb, metalness: 0.28, roughness: 0.38, panel: 1.4, line: 0x7f99ab, lineStrength: 0.22, tint: 0.08 },
  trim: { base: 0x52616f, metalness: 0.62, roughness: 0.3, panel: 0.6, line: 0x8fa9bb, lineStrength: 0.26 },
  concrete: { base: 0x4b504f, metalness: 0.06, roughness: 0.9, panel: 3.4, line: 0x2b302f, lineStrength: 0.2, tint: 0.07, grime: 0.12 },
  concreteDark: { base: 0x2d3232, metalness: 0.04, roughness: 0.94, panel: 4.2, line: 0x171b1b, lineStrength: 0.16, grime: 0.14 },
  rust: { base: 0x6d432b, metalness: 0.5, roughness: 0.68, panel: 1.15, line: 0x2d1a12, lineStrength: 0.34, tint: 0.24, grime: 0.2 },
  pipeMetal: { base: 0x3d4a52, metalness: 0.82, roughness: 0.34, panel: 2.0, line: 0x1d272d, lineStrength: 0.26, tint: 0.1 },
  vent: { base: 0x2d353b, metalness: 0.62, roughness: 0.5, panel: 0.8, line: 0x171d21, lineStrength: 0.4, tint: 0.08 },
  panel: { base: 0x39444c, metalness: 0.5, roughness: 0.42, panel: 1.5, line: 0x6e8494, lineStrength: 0.3, tint: 0.14 },
  warning: { base: 0x2a2a2a, metalness: 0.3, roughness: 0.58, panel: 1.3, stripes: true },
  rubber: { base: 0x15191c, metalness: 0.03, roughness: 0.96, panel: 99, tint: 0.04 },
  copper: { base: 0x8a4f2c, metalness: 0.78, roughness: 0.38, panel: 1.5, line: 0x4a2314, lineStrength: 0.24, tint: 0.18 },
  glassDark: { base: 0x18313c, metalness: 0.25, roughness: 0.08, panel: 99, transparent: true, opacity: 0.24, flat: true },
  emissiveCyan: { base: 0x000000, metalness: 0, roughness: 1, panel: 1, emissive: 0x28e6ff, emissiveIntensity: 1.5 },
  emissiveOrange: { base: 0x000000, metalness: 0, roughness: 1, panel: 1, emissive: 0xff7a2a, emissiveIntensity: 1.5 },
  emissiveBlue: { base: 0x000000, metalness: 0, roughness: 1, panel: 1, emissive: 0x6f9bff, emissiveIntensity: 1.5 },
  emissiveViolet: { base: 0x000000, metalness: 0, roughness: 1, panel: 1, emissive: 0xa05cff, emissiveIntensity: 1.5 },
  emissiveWhite: { base: 0x000000, metalness: 0, roughness: 1, panel: 1, emissive: 0xd8f4ff, emissiveIntensity: 1.3 },
  emissiveRed: { base: 0x000000, metalness: 0, roughness: 1, panel: 1, emissive: 0xff3b2f, emissiveIntensity: 1.6 },
  emissiveAmber: { base: 0x000000, metalness: 0, roughness: 1, panel: 1, emissive: 0xffa53a, emissiveIntensity: 1.55 },
  emissiveLime: { base: 0x000000, metalness: 0, roughness: 1, panel: 1, emissive: 0x9dff5a, emissiveIntensity: 1.35 },
  energy: { base: 0x37f0ff, metalness: 0, roughness: 1, panel: 1, transparent: true, opacity: 0.3, flat: true },
  tile: { base: 0x6b6472, metalness: 0.18, roughness: 0.5, panel: 1.1, line: 0xb7a8c6, lineStrength: 0.28, tint: 0.18 },
  tileDark: { base: 0x3a3440, metalness: 0.22, roughness: 0.56, panel: 1.5, line: 0x7c6a8a, lineStrength: 0.24, tint: 0.16 },
  canopy: { base: 0x5c2333, metalness: 0.05, roughness: 0.82, panel: 2.2, line: 0x2a0f18, lineStrength: 0.2, tint: 0.14 },
  shipHull: { base: 0x5a6672, metalness: 0.55, roughness: 0.44, panel: 2.2, line: 0x2c3945, lineStrength: 0.3, tint: 0.12, grime: 0.1 },
  shipFloor: { base: 0x2c3540, metalness: 0.5, roughness: 0.52, panel: 1.6, line: 0x56687a, lineStrength: 0.36, tint: 0.12 },
  alienRock: { base: 0x252a37, metalness: 0.16, roughness: 0.74, panel: 2.6, line: 0x6d5da0, lineStrength: 0.22, tint: 0.2, emissive: 0x0d0a1f, emissiveIntensity: 0.3 },
  alienPanel: { base: 0x34434a, metalness: 0.34, roughness: 0.5, panel: 1.0, line: 0x76e6c4, lineStrength: 0.26, tint: 0.18, emissive: 0x06201a, emissiveIntensity: 0.28 },
};

function hex(c: number): string {
  return `vec3(${new THREE.Color(c).r.toFixed(4)},${new THREE.Color(c).g.toFixed(4)},${new THREE.Color(c).b.toFixed(4)})`;
}

function createSurface(spec: SurfaceSpec, key: string, lowCost = false): THREE.Material {
  if (spec.emissive !== undefined) {
    const m = lowCost
      ? new THREE.MeshBasicMaterial({
          color: spec.emissive,
          toneMapped: false,
        })
      : new THREE.MeshStandardMaterial({
          color: 0x040404,
          emissive: spec.emissive,
          emissiveIntensity: spec.emissiveIntensity ?? 2.2,
          metalness: 0.1,
          roughness: 0.5,
          toneMapped: false,
        });
    m.userData.surfaceKey = key;
    return m;
  }
  if (key === 'glass' || key === 'glassDark') {
    if (lowCost) {
      const m = new THREE.MeshBasicMaterial({
        color: spec.base,
        transparent: true,
        opacity: spec.opacity ?? 0.17,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      m.userData.surfaceKey = key;
      return m;
    }
    const m = new THREE.MeshPhysicalMaterial({
      color: spec.base,
      metalness: 0.1,
      roughness: 0.05,
      emissive: key === 'glassDark' ? 0x06161d : 0x0a2230,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: spec.opacity ?? 0.17,
      side: THREE.DoubleSide,
      depthWrite: false,
      envMapIntensity: 1.4,
    });
    m.userData.surfaceKey = key;
    return m;
  }
  if (key === 'energy') {
    const m = new THREE.MeshBasicMaterial({
      color: 0x37f0ff,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    m.userData.surfaceKey = key;
    return m;
  }

  if (lowCost) {
    const m = new THREE.MeshLambertMaterial({
      color: spec.base,
      emissive: spec.emissive ?? 0x000000,
      emissiveIntensity: spec.emissiveIntensity ?? 0,
    });
    m.userData.surfaceKey = key;
    return m;
  }

  const material = new THREE.MeshStandardMaterial({
    color: spec.base,
    metalness: spec.metalness,
    roughness: spec.roughness,
    emissive: spec.emissive ?? 0x000000,
    emissiveIntensity: spec.emissiveIntensity ?? 0,
  });
  material.userData.surfaceKey = key;

  const panel = spec.panel;
  const lineColor = hex(spec.line ?? 0x40525f);
  const lineStrength = spec.lineStrength ?? 0.25;
  const tint = spec.tint ?? 0.12;
  const grime = spec.grime ?? 0.06;
  const stripes = spec.stripes ? 1 : 0;

  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vLhWorldPos;
varying vec3 vLhWorldNormal;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
vec4 lhWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
lhWorld = instanceMatrix * lhWorld;
#endif
lhWorld = modelMatrix * lhWorld;
vLhWorldPos = lhWorld.xyz;
vec3 lhN = objectNormal;
#ifdef USE_INSTANCING
lhN = mat3(instanceMatrix) * lhN;
#endif
vLhWorldNormal = normalize(mat3(modelMatrix) * lhN);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vLhWorldPos;
varying vec3 vLhWorldNormal;
float lhHash(vec2 p){
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
vec3 lhAbsN = abs(normalize(vLhWorldNormal));
vec2 lhUv = lhAbsN.y > 0.5
  ? vLhWorldPos.xz
  : (lhAbsN.x > 0.5 ? vLhWorldPos.zy : vLhWorldPos.xy);
${
  stripes
    ? `
float lhStripe = step(0.5, fract((lhUv.x + lhUv.y) / 1.6));
diffuseColor.rgb = mix(vec3(0.62, 0.38, 0.05), vec3(0.035, 0.04, 0.045), lhStripe);
`
    : `
vec2 lhPuv = lhUv / ${panel.toFixed(3)};
vec2 lhPix = max(fwidth(lhPuv), vec2(0.0001));
vec2 lhEdge = abs(fract(lhPuv - 0.5) - 0.5) / lhPix;
float lhLine = 1.0 - min(min(lhEdge.x, lhEdge.y), 1.0);
float lhPanelTint = lhHash(floor(lhPuv));
diffuseColor.rgb *= ${(1 - tint / 2).toFixed(3)} + ${tint.toFixed(3)} * lhPanelTint;
diffuseColor.rgb = mix(diffuseColor.rgb, ${lineColor}, lhLine * ${lineStrength.toFixed(3)});
float lhGrime = lhHash(floor(vLhWorldPos.xz * 0.42 + vLhWorldPos.y * 0.3));
diffuseColor.rgb *= ${(1 - grime).toFixed(3)} + ${grime.toFixed(3)} * lhGrime;
`
}`,
      );
  };
  material.customProgramCacheKey = () => `lh-surface-${key}`;
  return material;
}

export class MaterialLibrary {
  private materials = new Map<BlockStyle, THREE.Material>();
  private disposables: THREE.Material[] = [];

  constructor(lowCost = false) {
    (Object.keys(SPECS) as BlockStyle[]).forEach((style) => {
      const mat = createSurface(SPECS[style], style, lowCost);
      this.materials.set(style, mat);
      this.disposables.push(mat);
    });
  }

  get(style: BlockStyle): THREE.Material {
    return this.materials.get(style) ?? this.materials.get('metal')!;
  }

  isEmissive(style: BlockStyle): boolean {
    return style.startsWith('emissive') || style === 'energy';
  }

  dispose(): void {
    for (const m of this.disposables) m.dispose();
    this.disposables = [];
    this.materials.clear();
  }
}

/** Soft radial glow texture for sprites and particles. */
export function makeGlowTexture(size = 128): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.75)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeTextSprite(text: string, color: string, options?: { sub?: string; wide?: boolean }): THREE.Sprite {
  const w = 512;
  const h = options?.wide ? 160 : 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 44px "Segoe UI", Inter, system-ui, sans-serif';
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.fillText(text.toUpperCase().slice(0, 18), w / 2, options?.sub ? h / 2 - 18 : h / 2);
  if (options?.sub) {
    ctx.font = '500 24px "Segoe UI", Inter, system-ui, sans-serif';
    ctx.globalAlpha = 0.65;
    ctx.fillText(options.sub, w / 2, h / 2 + 30);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  const material = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(options?.wide ? 4.4 : 3.2, options?.wide ? 1.4 : 0.8, 1);
  return sprite;
}
