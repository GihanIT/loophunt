import * as THREE from 'three';
import { WEAPONS, type WeaponId } from '@shared/config/weapons';
import type { GrenadeSpawnMessage, TracerSegment } from '@shared/types';
import type { QualityProfile } from '../core/Renderer';
import { makeGlowTexture } from './Materials';

interface Tracer {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  width: number;
}

interface SpriteFx {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  life: number;
  maxLife: number;
  grow: number;
  baseScale: number;
}

interface RingFx {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  from: number;
  to: number;
  grow: number;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  r: number;
  g: number;
  b: number;
  drag: number;
  gravity: number;
}

interface GrenadeFx {
  mesh: THREE.Group;
  glow: THREE.Sprite;
  id: number;
}

interface ShellFx {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  spin: number;
}

interface SmokeFx {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  life: number;
  maxLife: number;
  baseScale: number;
}

const UP = new THREE.Vector3(0, 0, 1);

export class Effects {
  private scene: THREE.Scene;
  private profile: QualityProfile;
  private glow = makeGlowTexture(128);
  private disposables: { dispose: () => void }[] = [];

  private tracers: Tracer[] = [];
  private sprites: SpriteFx[] = [];
  private rings: RingFx[] = [];
  private particles: Particle[] = [];
  private particleGeo: THREE.BufferGeometry;
  private particleMat: THREE.ShaderMaterial;
  private posAttr!: THREE.BufferAttribute;
  private colorAttr!: THREE.BufferAttribute;
  private alphaAttr!: THREE.BufferAttribute;
  private sizeAttr!: THREE.BufferAttribute;
  private maxParticles: number;
  private grenades = new Map<number, GrenadeFx>();
  private eventLights: { light: THREE.PointLight; life: number; maxLife: number; intensity: number }[] = [];
  private shells: ShellFx[] = [];
  private smoke: SmokeFx[] = [];
  private muzzleLight: THREE.PointLight;
  private muzzleLife = 0;
  private muzzleMaxLife = 0.1;
  private muzzleIntensity = 0;
  private shellGeo: THREE.BoxGeometry;
  private shellMat: THREE.MeshStandardMaterial;
  private grenadeMat: THREE.MeshStandardMaterial;
  private grenadeCoreMat: THREE.MeshBasicMaterial;
  private grenadeGeo: THREE.SphereGeometry;
  private grenadeCoreGeo: THREE.SphereGeometry;

  constructor(scene: THREE.Scene, profile: QualityProfile) {
    this.scene = scene;
    this.profile = profile;
    this.maxParticles = Math.floor(1400 * Math.max(0.35, profile.particleScale));

    this.particleGeo = this.track(new THREE.BufferGeometry());
    this.posAttr = this.track(new THREE.BufferAttribute(new Float32Array(this.maxParticles * 3), 3));
    this.colorAttr = this.track(new THREE.BufferAttribute(new Float32Array(this.maxParticles * 3), 3));
    this.alphaAttr = this.track(new THREE.BufferAttribute(new Float32Array(this.maxParticles), 1));
    this.sizeAttr = this.track(new THREE.BufferAttribute(new Float32Array(this.maxParticles), 1));
    this.posAttr.setUsage(THREE.DynamicDrawUsage);
    this.colorAttr.setUsage(THREE.DynamicDrawUsage);
    this.alphaAttr.setUsage(THREE.DynamicDrawUsage);
    this.sizeAttr.setUsage(THREE.DynamicDrawUsage);
    this.particleGeo.setAttribute('position', this.posAttr);
    this.particleGeo.setAttribute('aColor', this.colorAttr);
    this.particleGeo.setAttribute('aAlpha', this.alphaAttr);
    this.particleGeo.setAttribute('aSize', this.sizeAttr);
    this.particleGeo.setDrawRange(0, 0);
    this.particleMat = this.track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {},
        vertexShader: `
          attribute vec3 aColor;
          attribute float aAlpha;
          attribute float aSize;
          varying vec3 vColor;
          varying float vAlpha;
          void main() {
            vColor = aColor;
            vAlpha = aAlpha;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_Position = projectionMatrix * mv;
            gl_PointSize = clamp(aSize * (760.0 / max(1.0, -mv.z)), 1.0, 72.0);
          }
        `,
        fragmentShader: `
          varying vec3 vColor;
          varying float vAlpha;
          void main() {
            vec2 uv = gl_PointCoord - 0.5;
            float d = length(uv);
            float a = smoothstep(0.5, 0.05, d);
            if (a <= 0.001) discard;
            gl_FragColor = vec4(vColor, vAlpha * a);
          }
        `,
      }),
    );
    const points = new THREE.Points(this.particleGeo, this.particleMat);
    points.frustumCulled = false;
    points.renderOrder = 20;
    scene.add(points);
    this.track(points);

    const boxGeo = this.track(new THREE.BoxGeometry(1, 1, 1));
    for (let i = 0; i < 44; i++) {
      const mat = this.track(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      const mesh = new THREE.Mesh(boxGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.tracers.push({ mesh, mat, life: 0, maxLife: 0.1, width: 0.03 });
    }

    for (let i = 0; i < 36; i++) {
      const mat = this.track(
        new THREE.SpriteMaterial({
          map: this.glow,
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.frustumCulled = false;
      scene.add(sprite);
      this.sprites.push({ sprite, mat, life: 0, maxLife: 0.3, grow: 1, baseScale: 0.4 });
    }

    const ringGeo = this.track(new THREE.RingGeometry(0.86, 1, 48));
    for (let i = 0; i < 12; i++) {
      const mat = this.track(
        new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      mesh.rotation.x = -Math.PI / 2;
      scene.add(mesh);
      this.rings.push({ mesh, mat, life: 0, maxLife: 0.6, from: 0.2, to: 2, grow: 1 });
    }

    this.grenadeMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x131a20,
        metalness: 0.8,
        roughness: 0.3,
        emissive: 0x37f0ff,
        emissiveIntensity: 0.6,
      }),
    );
    this.grenadeCoreMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x9afcff, toneMapped: false }),
    );
    this.grenadeGeo = this.track(new THREE.SphereGeometry(0.17, 12, 10));
    this.grenadeCoreGeo = this.track(new THREE.SphereGeometry(0.09, 10, 8));

    this.shellGeo = this.track(new THREE.BoxGeometry(0.028, 0.028, 0.075));
    this.shellMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0xb88945, metalness: 0.8, roughness: 0.35 }),
    );
    for (let i = 0; i < 20; i++) {
      const mesh = new THREE.Mesh(this.shellGeo, this.shellMat);
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.shells.push({ mesh, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.9, spin: 0 });
    }

    for (let i = 0; i < 14; i++) {
      const mat = this.track(
        new THREE.SpriteMaterial({
          map: this.glow,
          color: 0x7f8a92,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.NormalBlending,
          toneMapped: false,
        }),
      );
      const sprite = new THREE.Sprite(mat);
      sprite.visible = false;
      sprite.frustumCulled = false;
      scene.add(sprite);
      this.smoke.push({ sprite, mat, life: 0, maxLife: 0.7, baseScale: 0.25 });
    }

    this.muzzleLight = new THREE.PointLight(0xffffff, 0, 14, 1.8);
    this.muzzleLight.position.set(0, 0, 0);
    scene.add(this.muzzleLight);
  }

  private track<T extends { dispose: () => void }>(o: T): T {
    this.disposables.push(o);
    return o;
  }

  // ------------------------------------------------------------------ tracer

  tracer(from: THREE.Vector3, to: THREE.Vector3, color: number, width: number, life = 0.09): void {
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = dir.length();
    if (len < 0.05) return;
    const t = this.tracers.find((x) => x.life <= 0);
    if (!t) return;
    t.life = life;
    t.maxLife = life;
    t.width = width;
    t.mat.color.setHex(color);
    t.mat.opacity = 0.9;
    t.mesh.position.copy(from).addScaledVector(dir, 0.5);
    t.mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
    t.mesh.scale.set(width, width, len);
    t.mesh.visible = true;
  }

  beam(from: THREE.Vector3, to: THREE.Vector3, color: number, width = 0.12, life = 0.22): void {
    this.tracer(from, to, color, width, life);
  }

  /** A fixed pooled world light avoids shader recompiles from adding/removing lights. */
  muzzleFlash(pos: THREE.Vector3, color: number, intensity = 18): void {
    this.muzzleLight.position.copy(pos);
    this.muzzleLight.color.setHex(color);
    this.muzzleLife = 0.085;
    this.muzzleMaxLife = 0.085;
    this.muzzleIntensity = intensity;
    this.muzzleLight.intensity = intensity;
  }

  /** A short-lived translucent smoke puff at the muzzle. */
  smokePuff(pos: THREE.Vector3, scale = 0.28): void {
    const puff = this.smoke.find((s) => s.life <= 0);
    if (!puff) return;
    puff.life = 0.7;
    puff.maxLife = 0.7;
    puff.baseScale = scale;
    puff.mat.opacity = 0.22;
    puff.sprite.position.copy(pos);
    puff.sprite.position.y += 0.02;
    puff.sprite.scale.setScalar(scale);
    puff.sprite.visible = true;
    puff.sprite.material.rotation = Math.random() * Math.PI * 2;
  }

  /** Eject a brass casing from a shot. */
  shell(pos: THREE.Vector3, dir: THREE.Vector3, up = 0.7): void {
    const shell = this.shells.find((s) => s.life <= 0);
    if (!shell) return;
    shell.life = 0.9;
    shell.maxLife = 0.9;
    shell.mesh.position.copy(pos);
    shell.vx = dir.x * 2.2 + (Math.random() - 0.5) * 1.2;
    shell.vy = up + Math.random() * 1.4;
    shell.vz = dir.z * 2.2 + (Math.random() - 0.5) * 1.2;
    shell.spin = (Math.random() - 0.5) * 22;
    shell.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    shell.mesh.visible = true;
  }

  // ------------------------------------------------------------------ sprite

  flash(pos: THREE.Vector3, color: number, scale = 0.8, life = 0.25, grow = 1.6): void {
    const s = this.sprites.find((x) => x.life <= 0);
    if (!s) return;
    s.life = life;
    s.maxLife = life;
    s.baseScale = scale;
    s.grow = grow;
    s.mat.color.setHex(color);
    s.mat.opacity = 0.95;
    s.sprite.position.copy(pos);
    s.sprite.scale.setScalar(scale);
    s.sprite.visible = true;
    s.sprite.material.rotation = Math.random() * Math.PI * 2;
  }

  ring(pos: THREE.Vector3, color: number, from = 0.3, to = 2.5, life = 0.5, vertical = false): void {
    const r = this.rings.find((x) => x.life <= 0);
    if (!r) return;
    r.life = life;
    r.maxLife = life;
    r.from = from;
    r.to = to;
    r.grow = 1;
    r.mat.color.setHex(color);
    r.mat.opacity = 0.85;
    r.mesh.position.copy(pos);
    r.mesh.scale.setScalar(from);
    r.mesh.rotation.set(vertical ? Math.PI / 2 : -Math.PI / 2, Math.random() * Math.PI, 0);
    r.mesh.visible = true;
  }

  // ---------------------------------------------------------------- particles

  emitBurst(
    pos: THREE.Vector3,
    count: number,
    color: number,
    opts: {
      speed?: number;
      size?: number;
      life?: number;
      spread?: number;
      gravity?: number;
      drag?: number;
      upward?: number;
      colors?: number[];
    } = {},
  ): void {
    const n = Math.max(2, Math.round(count * this.profile.particleScale));
    const c = new THREE.Color(color);
    const speed = opts.speed ?? 4;
    const size = opts.size ?? 0.09;
    const life = opts.life ?? 0.6;
    const spread = opts.spread ?? 1;
    for (let i = 0; i < n; i++) {
      if (this.particles.length >= this.maxParticles) break;
      const dir = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
      ).normalize();
      dir.y = Math.abs(dir.y) * spread + (opts.upward ?? 0) * 0.5;
      const sp = speed * (0.35 + Math.random() * 0.9);
      const col = opts.colors && opts.colors.length
        ? new THREE.Color(opts.colors[Math.floor(Math.random() * opts.colors.length)])
        : c;
      this.particles.push({
        x: pos.x,
        y: pos.y,
        z: pos.z,
        vx: dir.x * sp,
        vy: dir.y * sp,
        vz: dir.z * sp,
        life: life * (0.5 + Math.random() * 0.8),
        maxLife: life,
        size: size * (0.5 + Math.random()),
        r: col.r,
        g: col.g,
        b: col.b,
        drag: opts.drag ?? 1.8,
        gravity: opts.gravity ?? 5,
      });
    }
  }

  // ----------------------------------------------------------------- effects

  impact(pos: THREE.Vector3, color: number, heavy = false): void {
    this.flash(pos, color, heavy ? 0.5 : 0.22, heavy ? 0.28 : 0.16, 2.4);
    this.emitBurst(pos, heavy ? 14 : 6, color, { speed: heavy ? 5 : 3.2, size: 0.06, life: 0.35, gravity: 8 });
  }

  shot(weapon: WeaponId, segments: TracerSegment[], hits: { x: number; y: number; z: number; headshot: boolean }[]): void {
    const cfg = WEAPONS[weapon];
    const from = new THREE.Vector3();
    const to = new THREE.Vector3();
    for (const seg of segments) {
      from.set(seg.ax, seg.ay, seg.az);
      to.set(seg.bx, seg.by, seg.bz);
      this.tracer(from, to, cfg.color, cfg.tracerWidth, weapon === 'railgun' ? 0.32 : 0.1);
    }
    if (weapon === 'railgun' && segments.length > 0) {
      const s = segments[0];
      this.flash(new THREE.Vector3(s.bx, s.by, s.bz), cfg.glow, 1.4, 0.3, 1.4);
    }
    for (const h of hits) {
      this.impact(new THREE.Vector3(h.x, h.y, h.z), cfg.glow, h.headshot);
    }
    for (const seg of segments) {
      const endpoint = new THREE.Vector3(seg.bx, seg.by, seg.bz);
      const matched = hits.some((h) => endpoint.distanceToSquared(new THREE.Vector3(h.x, h.y, h.z)) < 0.16);
      if (!matched) this.impact(endpoint, cfg.color, false);
    }
  }

  explosion(pos: THREE.Vector3, radius: number, color = 0xffa53a): void {
    this.flash(pos, 0xfff1cf, radius * 0.9, 0.28, 2.2);
    this.flash(pos, color, radius * 1.6, 0.5, 1.9);
    this.ring(new THREE.Vector3(pos.x, pos.y - 0.6, pos.z), color, 0.6, radius * 1.7, 0.7);
    this.ring(pos, 0xfff3d6, 0.2, radius * 0.8, 0.35, true);
    this.emitBurst(pos, 90, color, {
      speed: radius * 3.1,
      size: 0.18,
      life: 0.9,
      gravity: 7,
      drag: 2.2,
      colors: [color, 0xfff1c0, 0xff6a2a, 0x9afcff],
    });
    this.emitBurst(pos, 40, 0x556677, {
      speed: radius * 1.1,
      size: 0.3,
      life: 1.4,
      gravity: -1,
      drag: 1.2,
      colors: [0x334455, 0x445566],
    });
  }

  paradox(pos: THREE.Vector3): void {
    this.flash(pos, 0xff5bd5, 1.1, 0.4, 2.2);
    this.ring(pos, 0x37f0ff, 0.2, 4.2, 0.6, true);
    this.ring(pos, 0xff5bd5, 0.2, 3.4, 0.8, true);
    this.ring(new THREE.Vector3(pos.x, Math.max(0.05, pos.y - 1), pos.z), 0xb768ff, 0.4, 3.5, 0.9);
    this.emitBurst(pos, 70, 0xb768ff, {
      speed: 8,
      size: 0.12,
      life: 0.9,
      gravity: 0,
      drag: 2,
      colors: [0x37f0ff, 0xff5bd5, 0xb768ff, 0xffffff],
    });
  }

  paradoxEvent(pos: THREE.Vector3, radius: number, seed: number): void {
    const cyan = 0x37f0ff;
    const violet = 0xb768ff;
    this.flash(new THREE.Vector3(pos.x, pos.y + 1.2, pos.z), cyan, Math.min(3.2, radius * 0.32), 0.5, 2.1);
    this.ring(new THREE.Vector3(pos.x, pos.y + 0.06, pos.z), cyan, 0.5, radius, 1.15);
    this.ring(new THREE.Vector3(pos.x, pos.y + 0.4, pos.z), violet, 0.3, radius * 0.72, 1.3);
    this.emitBurst(new THREE.Vector3(pos.x, pos.y + 0.9, pos.z), 34, violet, {
      speed: 2.2 + (seed % 7) * 0.12,
      size: 0.08,
      life: 1.1,
      gravity: -0.6,
      drag: 0.9,
      colors: [cyan, violet, 0xffffff],
    });
    const light = new THREE.PointLight(violet, 0, Math.min(14, radius * 2.2), 1.8);
    light.position.set(pos.x, pos.y + 1.6, pos.z);
    this.scene.add(light);
    this.eventLights.push({ light, life: 1.6, maxLife: 1.6, intensity: 16 });
    const light2 = new THREE.PointLight(cyan, 0, Math.min(12, radius * 1.8), 1.9);
    light2.position.set(pos.x, pos.y + 0.6, pos.z);
    this.scene.add(light2);
    this.eventLights.push({ light: light2, life: 1.2, maxLife: 1.2, intensity: 9 });
  }

  elimination(pos: THREE.Vector3, color: number): void {
    this.flash(pos, color, 1.1, 0.5, 1.5);
    this.ring(pos, color, 0.2, 2.8, 0.7);
    this.emitBurst(new THREE.Vector3(pos.x, pos.y + 1, pos.z), 80, color, {
      speed: 5.5,
      size: 0.1,
      life: 1.2,
      gravity: 1,
      drag: 1.4,
    });
  }

  beacon(pos: THREE.Vector3, color: number): void {
    this.flash(new THREE.Vector3(pos.x, pos.y + 1.4, pos.z), color, 1.4, 0.5, 1.5);
    this.ring(new THREE.Vector3(pos.x, pos.y + 0.05, pos.z), color, 0.4, 3.2, 0.9);
    this.emitBurst(new THREE.Vector3(pos.x, pos.y + 0.4, pos.z), 44, color, {
      speed: 1.6,
      size: 0.08,
      life: 1.5,
      gravity: -2.2,
      drag: 0.8,
      upward: 1,
    });
    for (let i = 0; i < 3; i++) {
      this.ring(new THREE.Vector3(pos.x, pos.y + 0.5 + i * 0.45, pos.z), color, 0.5, 2.4, 0.7 - i * 0.1);
    }
  }

  scanPulse(pos: THREE.Vector3): void {
    this.ring(new THREE.Vector3(pos.x, pos.y + 0.15, pos.z), 0x37f0ff, 0.4, 42, 1.1);
    this.flash(new THREE.Vector3(pos.x, pos.y + 1.2, pos.z), 0x37f0ff, 1.2, 0.35, 2.4);
  }

  respawn(pos: THREE.Vector3, color: number): void {
    this.flash(new THREE.Vector3(pos.x, pos.y + 0.9, pos.z), color, 0.8, 0.4, 1.6);
    this.ring(new THREE.Vector3(pos.x, pos.y + 0.05, pos.z), color, 0.3, 2.2, 0.6);
    this.emitBurst(new THREE.Vector3(pos.x, pos.y + 0.7, pos.z), 30, color, {
      speed: 2.5,
      size: 0.08,
      life: 0.9,
      gravity: -3,
      drag: 1.2,
      upward: 1,
    });
  }

  // ----------------------------------------------------------------- grenade

  spawnGrenade(msg: GrenadeSpawnMessage): void {
    if (this.grenades.has(msg.grenadeId)) return;
    const group = new THREE.Group();
    const sphere = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    group.add(sphere);
    const core = new THREE.Mesh(this.grenadeCoreGeo, this.grenadeCoreMat);
    group.add(core);
    const glowMat = new THREE.SpriteMaterial({
      map: this.glow,
      color: 0x37f0ff,
      transparent: true,
      opacity: 0.75,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.setScalar(0.8);
    group.add(glow);
    group.position.set(msg.x, msg.y, msg.z);
    this.scene.add(group);
    this.grenades.set(msg.grenadeId, { mesh: group, glow, id: msg.grenadeId });
  }

  removeGrenade(id: number): void {
    const g = this.grenades.get(id);
    if (!g) return;
    this.scene.remove(g.mesh);
    g.glow.material.dispose();
    this.grenades.delete(id);
  }

  clearGrenades(): void {
    for (const id of [...this.grenades.keys()]) this.removeGrenade(id);
  }

  update(dt: number, time: number): void {
    for (const t of this.tracers) {
      if (t.life <= 0) continue;
      t.life -= dt;
      const k = Math.max(0, t.life / t.maxLife);
      t.mat.opacity = k * 0.9;
      t.mesh.scale.x = t.width * (0.6 + k * 0.6);
      t.mesh.scale.y = t.width * (0.6 + k * 0.6);
      if (t.life <= 0) t.mesh.visible = false;
    }
    for (const s of this.sprites) {
      if (s.life <= 0) continue;
      s.life -= dt;
      const k = Math.max(0, s.life / s.maxLife);
      s.mat.opacity = k * 0.95;
      const scale = s.baseScale * (1 + (1 - k) * (s.grow - 1));
      s.sprite.scale.setScalar(scale);
      if (s.life <= 0) s.sprite.visible = false;
    }
    for (const r of this.rings) {
      if (r.life <= 0) continue;
      r.life -= dt;
      const k = 1 - Math.max(0, r.life / r.maxLife);
      const scale = r.from + (r.to - r.from) * k;
      r.mat.opacity = (1 - k) * 0.85;
      r.mesh.scale.setScalar(Math.max(0.001, scale));
      if (r.life <= 0) r.mesh.visible = false;
    }

    for (let i = this.eventLights.length - 1; i >= 0; i--) {
      const ev = this.eventLights[i];
      ev.life -= dt;
      const k = Math.max(0, ev.life / ev.maxLife);
      ev.light.intensity = Math.sin(Math.PI * (1 - k)) * ev.intensity;
      if (ev.life <= 0) {
        this.scene.remove(ev.light);
        ev.light.dispose();
        this.eventLights.splice(i, 1);
      }
    }

    if (this.muzzleLife > 0) {
      this.muzzleLife = Math.max(0, this.muzzleLife - dt);
      const k = this.muzzleLife / this.muzzleMaxLife;
      this.muzzleLight.intensity = this.muzzleIntensity * k * k;
    } else {
      this.muzzleLight.intensity = 0;
    }

    for (const shell of this.shells) {
      if (shell.life <= 0) continue;
      shell.life -= dt;
      shell.vy -= 12 * dt;
      shell.mesh.position.x += shell.vx * dt;
      shell.mesh.position.y += shell.vy * dt;
      shell.mesh.position.z += shell.vz * dt;
      shell.mesh.rotation.x += shell.spin * dt;
      shell.mesh.rotation.z += shell.spin * 0.7 * dt;
      if (shell.mesh.position.y < 0.04) {
        shell.mesh.position.y = 0.04;
        shell.vy = Math.abs(shell.vy) * 0.25;
        shell.vx *= 0.5;
        shell.vz *= 0.5;
      }
      if (shell.life <= 0) shell.mesh.visible = false;
    }

    for (const puff of this.smoke) {
      if (puff.life <= 0) continue;
      puff.life -= dt;
      const k = Math.max(0, puff.life / puff.maxLife);
      puff.mat.opacity = k * 0.22;
      puff.sprite.position.y += dt * 0.18;
      puff.sprite.scale.setScalar(puff.baseScale * (1 + (1 - k) * 2.2));
      if (puff.life <= 0) puff.sprite.visible = false;
    }

    // particles
    let write = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
        continue;
      }
      const dragK = Math.exp(-p.drag * dt);
      p.vx *= dragK;
      p.vz *= dragK;
      p.vy = p.vy * dragK - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.02) {
        p.y = 0.02;
        p.vy = Math.abs(p.vy) * 0.25;
      }
    }
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      const k = clamp01(p.life / p.maxLife);
      this.posAttr.setXYZ(write, p.x, p.y, p.z);
      this.colorAttr.setXYZ(write, p.r, p.g, p.b);
      this.alphaAttr.setX(write, k);
      this.sizeAttr.setX(write, p.size * (0.4 + k * 0.6));
      write++;
    }
    this.particleGeo.setDrawRange(0, write);
    this.posAttr.needsUpdate = true;
    this.colorAttr.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;

    for (const g of this.grenades.values()) {
      const pulse = 0.6 + Math.sin(time * 0.02 + g.id) * 0.25;
      g.glow.material.opacity = pulse;
      g.glow.scale.setScalar(0.7 + Math.sin(time * 0.013 + g.id) * 0.12);
      g.mesh.rotation.x += dt * 2.2;
      g.mesh.rotation.y += dt * 1.4;
    }
  }

  dispose(): void {
    for (const ev of this.eventLights) {
      this.scene.remove(ev.light);
      ev.light.dispose();
    }
    this.eventLights = [];
    for (const shell of this.shells) this.scene.remove(shell.mesh);
    this.shells = [];
    for (const puff of this.smoke) this.scene.remove(puff.sprite);
    this.smoke = [];
    this.scene.remove(this.muzzleLight);
    this.muzzleLight.dispose();
    this.clearGrenades();
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        /* ignore */
      }
    }
    this.disposables = [];
    this.glow.dispose();
  }
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
