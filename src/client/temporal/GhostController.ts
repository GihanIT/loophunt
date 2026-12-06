import * as THREE from 'three';
import { MAX_HEALTH, STATUS, clamp, lerpAngle } from '@shared/constants';
import { loopPoseAt, type LoopSampleLike } from '@shared/temporal/loopMath';
import type { LoopData } from '@shared/types';
import type { QualityProfile } from '../core/Renderer';
import { makeGlowTexture, makeTextSprite } from '../world/Materials';

export interface GhostPlayerView {
  id: string;
  loopId: number;
  status: number;
  health: number;
}

export interface GhostRosterEntry {
  id: string;
  name: string;
  color: string;
}

interface GhostEntry {
  id: string;
  name: string;
  color: string;
  group: THREE.Group;
  body: THREE.Group;
  material: THREE.ShaderMaterial;
  coreMaterial: THREE.MeshBasicMaterial;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  head: THREE.Mesh;
  footRing: THREE.Mesh;
  footRingMat: THREE.MeshBasicMaterial;
  glow: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  label: THREE.Sprite;
  labelMat: THREE.SpriteMaterial;
  barBg: THREE.Sprite;
  barFill: THREE.Sprite;
  barFillMat: THREE.SpriteMaterial;
  barBgMat: THREE.SpriteMaterial;
  trail: THREE.Line;
  trailMat: THREE.LineBasicMaterial;
  trailPositions: Float32Array;
  loop: LoopData | null;
  pendingLoop: LoopData | null;
  spawnT: number;
  flash: number;
  dying: boolean;
  deathT: number;
  hidden: boolean;
  revealUntil: number;
  walkPhase: number;
  labelKey: string;
  lastHealth: number;
}

interface SharedGeometry {
  torso: THREE.CapsuleGeometry;
  head: THREE.SphereGeometry;
  shoulder: THREE.BoxGeometry;
  hip: THREE.BoxGeometry;
  chest: THREE.BoxGeometry;
  arm: THREE.CapsuleGeometry;
  leg: THREE.CapsuleGeometry;
  boot: THREE.BoxGeometry;
  collar: THREE.BoxGeometry;
  ring: THREE.RingGeometry;
  lineWidth: number;
}

function bodyGeometry(): SharedGeometry {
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
    ring: new THREE.RingGeometry(0.5, 0.65, 32),
    lineWidth: 1,
  };
}

function whiteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 4;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 4, 4);
  return new THREE.CanvasTexture(canvas);
}

export class GhostController {
  private scene: THREE.Scene;
  private profile: QualityProfile;
  private geo: SharedGeometry;
  private entries = new Map<string, GhostEntry>();
  private roster = new Map<string, GhostRosterEntry>();
  private glowTex = makeGlowTexture(128);
  private white = whiteTexture();
  private lineGeo: THREE.BufferGeometry;
  private disposables: { dispose: () => void }[] = [];
  private selfId = '';
  private debugVisible = true;

  constructor(scene: THREE.Scene, profile: QualityProfile) {
    this.scene = scene;
    this.profile = profile;
    this.geo = bodyGeometry();
    this.lineGeo = new THREE.BufferGeometry();
    (Object.values(this.geo) as (THREE.BufferGeometry | number)[]).forEach((g) => {
      if (g instanceof THREE.BufferGeometry) this.disposables.push(g);
    });
  }

  setRoster(roster: GhostRosterEntry[]): void {
    this.roster.clear();
    for (const r of roster) this.roster.set(r.id, r);
  }

  setSelf(id: string): void {
    this.selfId = id;
  }

  private makeMaterial(color: string): THREE.ShaderMaterial {
    const c = new THREE.Color(color);
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: c },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uDissolve: { value: 0 },
        uFlash: { value: 0 },
        uScan: { value: 0 },
      },
      vertexShader: `
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying vec3 vViewDir;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorldPos = world.xyz;
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - world.xyz);
          gl_Position = projectionMatrix * viewMatrix * world;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uTime;
        uniform float uOpacity;
        uniform float uDissolve;
        uniform float uFlash;
        uniform float uScan;
        varying vec3 vNormalW;
        varying vec3 vWorldPos;
        varying vec3 vViewDir;
        float hash3(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }
        void main() {
          vec3 n = normalize(vNormalW);
          float rim = pow(1.0 - abs(dot(n, normalize(vViewDir))), 2.1);
          float scan = smoothstep(0.52, 1.0, sin(vWorldPos.y * 84.0 - uTime * 4.5) * 0.5 + 0.5);
          vec3 col = uColor * (0.5 + rim * 2.6 + scan * 0.34);
          col += vec3(0.65, 0.94, 1.0) * rim * 0.7;
          col = mix(col, vec3(1.6, 1.5, 1.7), uFlash * 0.8);
          col *= 1.0 + uScan * 0.85;
          float alpha = (0.2 + rim * 0.78 + scan * 0.13) * uOpacity;
          float cell = hash3(floor(vWorldPos * 16.0));
          float visible = smoothstep(0.0, 0.06, (1.0 - uDissolve) - cell + 0.06);
          if (visible < 0.02) discard;
          alpha *= visible;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      toneMapped: false,
    });
    this.disposables.push(mat);
    return mat;
  }

  private createEntry(view: GhostPlayerView, roster: GhostRosterEntry | undefined): GhostEntry {
    const name = roster?.name ?? 'UNKNOWN';
    const color = roster?.color ?? '#37f0ff';
    const material = this.makeMaterial(color);
    const coreMaterial = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(1.4),
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.disposables.push(coreMaterial);

    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);

    const torso = new THREE.Mesh(this.geo.torso, material);
    torso.position.y = 1.06;
    body.add(torso);
    const head = new THREE.Mesh(this.geo.head, material);
    head.position.y = 1.62;
    body.add(head);
    const shoulders = new THREE.Mesh(this.geo.shoulder, material);
    shoulders.position.y = 1.34;
    body.add(shoulders);
    const hips = new THREE.Mesh(this.geo.hip, material);
    hips.position.y = 0.84;
    body.add(hips);
    const chest = new THREE.Mesh(this.geo.chest, coreMaterial);
    chest.position.set(0, 1.1, -0.2);
    body.add(chest);
    const collar = new THREE.Mesh(this.geo.collar, material);
    collar.position.y = 1.44;
    body.add(collar);

    const armLGroup = new THREE.Group();
    armLGroup.position.set(-0.33, 1.34, 0);
    armLGroup.rotation.z = 0.1;
    const armL = new THREE.Mesh(this.geo.arm, material);
    armL.position.y = -0.27;
    armLGroup.add(armL);
    body.add(armLGroup);

    const armRGroup = new THREE.Group();
    armRGroup.position.set(0.33, 1.34, 0);
    armRGroup.rotation.z = -0.1;
    const armR = new THREE.Mesh(this.geo.arm, material);
    armR.position.y = -0.27;
    armRGroup.add(armR);
    body.add(armRGroup);

    const legLGroup = new THREE.Group();
    legLGroup.position.set(-0.13, 0.82, 0);
    const legL = new THREE.Mesh(this.geo.leg, material);
    legL.position.y = -0.33;
    legLGroup.add(legL);
    const bootL = new THREE.Mesh(this.geo.boot, material);
    bootL.position.set(0, -0.67, -0.04);
    legLGroup.add(bootL);
    body.add(legLGroup);

    const legRGroup = new THREE.Group();
    legRGroup.position.set(0.13, 0.82, 0);
    const legR = new THREE.Mesh(this.geo.leg, material);
    legR.position.y = -0.33;
    legRGroup.add(legR);
    const bootR = new THREE.Mesh(this.geo.boot, material);
    bootR.position.set(0, -0.67, -0.04);
    legRGroup.add(bootR);
    body.add(legRGroup);

    // holographic base ring
    const footRingMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    this.disposables.push(footRingMat);
    const footRing = new THREE.Mesh(this.geo.ring, footRingMat);
    footRing.rotation.x = -Math.PI / 2;
    footRing.position.y = 0.035;
    group.add(footRing);

    const glowMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.disposables.push(glowMat);
    const glow = new THREE.Sprite(glowMat);
    glow.position.y = 1.1;
    glow.scale.set(2.7, 3.5, 1);
    group.add(glow);

    const label = makeTextSprite(name, color);
    label.position.y = 2.62;
    label.scale.set(3.0, 0.6, 1);
    (label.material as THREE.SpriteMaterial).opacity = 0.9;
    (label.material as THREE.SpriteMaterial).depthTest = true;
    group.add(label);

    const barBgMat = new THREE.SpriteMaterial({
      map: this.white,
      color: 0x04080d,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
    });
    this.disposables.push(barBgMat);
    const barBg = new THREE.Sprite(barBgMat);
    barBg.position.y = 2.2;
    barBg.scale.set(1.4, 0.085, 1);
    group.add(barBg);

    const barFillMat = new THREE.SpriteMaterial({
      map: this.white,
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      depthTest: true,
      toneMapped: false,
    });
    this.disposables.push(barFillMat);
    const barFill = new THREE.Sprite(barFillMat);
    barFill.position.y = 2.2;
    barFill.scale.set(1.34, 0.05, 1);
    group.add(barFill);

    // trail
    const trailPositions = new Float32Array(18 * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeo.setDrawRange(0, 0);
    const trailMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(color),
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.disposables.push(trailGeo, trailMat);
    const trail = new THREE.Line(trailGeo, trailMat);
    trail.frustumCulled = false;
    this.scene.add(trail);

    this.scene.add(group);
    return {
      id: view.id,
      name,
      color,
      group,
      body,
      material,
      coreMaterial,
      armL: armLGroup,
      armR: armRGroup,
      legL: legLGroup,
      legR: legRGroup,
      head,
      footRing,
      footRingMat,
      glow,
      glowMat,
      label,
      labelMat: label.material as THREE.SpriteMaterial,
      barBg,
      barFill,
      barFillMat,
      barBgMat,
      trail,
      trailMat,
      trailPositions,
      loop: null,
      pendingLoop: null,
      spawnT: 0,
      flash: 0,
      dying: false,
      deathT: 0,
      hidden: true,
      revealUntil: 0,
      walkPhase: Math.random() * 6,
      labelKey: `${name}|${color}`,
      lastHealth: view.health,
    };
  }

  private updateLabel(entry: GhostEntry, view: GhostPlayerView): void {
    const roster = this.roster.get(view.id);
    const name = roster?.name ?? entry.name;
    const color = roster?.color ?? entry.color;
    const key = `${name}|${color}`;
    if (key === entry.labelKey) return;
    entry.group.remove(entry.label);
    entry.labelMat.dispose();
    if (entry.label.material.map) entry.label.material.map.dispose();
    const label = makeTextSprite(name, color);
    label.position.y = 2.62;
    label.scale.set(3.0, 0.6, 1);
    entry.group.add(label);
    entry.label = label;
    entry.labelMat = label.material as THREE.SpriteMaterial;
    entry.labelKey = key;
    entry.name = name;
    entry.color = color;
    entry.material.uniforms.uColor.value.set(color);
    entry.coreMaterial.color.set(new THREE.Color(color).multiplyScalar(1.4));
    entry.footRingMat.color.set(color);
    entry.glowMat.color.set(color);
    entry.barFillMat.color.set(color);
    entry.trailMat.color.set(color);
  }

  update(
    dt: number,
    serverNow: number,
    views: GhostPlayerView[],
    loops: Map<number, LoopData>,
    selfId: string,
    cameraPos: THREE.Vector3,
  ): void {
    this.selfId = selfId;
    const viewMap = new Map<string, GhostPlayerView>();
    for (const v of views) viewMap.set(v.id, v);

    for (const [id, entry] of this.entries) {
      if (!viewMap.has(id) && !entry.dying) {
        entry.deathT += dt;
        entry.material.uniforms.uDissolve.value = Math.min(1, entry.deathT / 0.5);
        entry.material.uniforms.uOpacity.value = Math.max(0, 0.6 - entry.deathT);
        if (entry.deathT > 0.6) {
          this.removeEntry(id);
        }
      }
    }

    const t = performance.now() / 1000;
    for (const view of views) {
      let entry = this.entries.get(view.id);
      if (!entry) {
        entry = this.createEntry(view, this.roster.get(view.id));
        this.entries.set(view.id, entry);
      }
      this.updateLabel(entry, view);

      const loop = view.loopId > 0 ? loops.get(view.loopId) : undefined;
      const isActive = view.status === STATUS.ACTIVE && !!loop;

      if (entry.dying) {
        entry.deathT += dt;
        const k = clamp(entry.deathT / 0.9, 0, 1);
        entry.material.uniforms.uDissolve.value = k;
        entry.material.uniforms.uOpacity.value = Math.max(0, 0.8 * (1 - k));
        entry.glowMat.opacity = Math.max(0, 0.2 * (1 - k));
        entry.footRingMat.opacity = Math.max(0, 0.35 * (1 - k));
        entry.labelMat.opacity = 0;
        entry.barBgMat.opacity = 0;
        entry.barFillMat.opacity = 0;
        entry.trail.visible = false;
        if (entry.deathT > 1.05) {
          entry.dying = false;
          entry.hidden = true;
          entry.group.visible = false;
        }
        continue;
      }

      if (!isActive) {
        entry.spawnT = 0;
        entry.material.uniforms.uOpacity.value = 0;
        entry.glowMat.opacity = 0;
        entry.footRingMat.opacity = 0;
        entry.labelMat.opacity = 0;
        entry.barBgMat.opacity = 0;
        entry.barFillMat.opacity = 0;
        entry.trail.visible = false;
        if (entry.group.visible) {
          entry.group.visible = false;
          entry.hidden = true;
        }
        continue;
      }

      // Loop switching: keep the old loop alive until the new one activates.
      if (!entry.loop || entry.loop.id !== loop.id) {
        if (serverNow + 4 < loop.startTime && entry.loop) {
          entry.pendingLoop = loop;
        } else if (serverNow + 4 >= loop.startTime) {
          entry.loop = loop;
          entry.pendingLoop = null;
          entry.spawnT = 0;
        }
      }
      if (entry.pendingLoop && serverNow + 4 >= entry.pendingLoop.startTime) {
        entry.loop = entry.pendingLoop;
        entry.pendingLoop = null;
        entry.spawnT = 0;
      }
      if (!entry.loop) continue;
      if (serverNow + 4 < entry.loop.startTime) continue;

      const pose = loopPoseAt(entry.loop, serverNow);
      entry.group.visible = this.debugVisible;
      entry.hidden = false;
      entry.spawnT += dt;
      entry.flash = Math.max(0, entry.flash - dt * 4.5);
      entry.walkPhase += dt * (2.4 + Math.min(pose.speed, 9) * 1.15);

      // Only begin the walk after the materialisation settles.
      const spawnFade = clamp(entry.spawnT / 0.45, 0, 1);
      const elapsed = pose.elapsed;
      const dur = entry.loop.durationMs;
      const boundary = clamp(Math.min(elapsed, dur - elapsed) / 150, 0, 1);
      const opacity = (0.4 + 0.6 * boundary) * (0.3 + 0.7 * spawnFade);

      const speedK = clamp(pose.speed / 6, 0, 1.25);
      const swing = Math.sin(entry.walkPhase) * 0.55 * speedK;
      const swing2 = Math.sin(entry.walkPhase + Math.PI) * 0.55 * speedK;
      entry.legL.rotation.x = swing;
      entry.legR.rotation.x = swing2;
      entry.armL.rotation.x = swing2 * 0.7;
      entry.armR.rotation.x = swing * 0.7;
      entry.body.position.y = Math.abs(Math.sin(entry.walkPhase * 2)) * 0.02 * speedK;
      entry.head.rotation.y = Math.sin(entry.walkPhase * 0.5) * 0.15;

      entry.group.position.set(pose.x, pose.y, pose.z);
      entry.group.rotation.y = lerpAngle(entry.group.rotation.y, pose.yaw, Math.min(1, dt * 14));

      entry.material.uniforms.uTime.value = t + (view.id.charCodeAt(0) % 10) * 0.37;
      entry.material.uniforms.uOpacity.value = opacity;
      entry.material.uniforms.uDissolve.value = clamp(1 - spawnFade, 0, 0.9) * 0.35;
      entry.material.uniforms.uFlash.value = entry.flash;

      const scanning = serverNow < entry.revealUntil;
      entry.material.depthTest = !scanning;
      entry.trailMat.depthTest = !scanning;
      entry.labelMat.depthTest = !scanning;
      entry.barBgMat.depthTest = !scanning;
      entry.barFillMat.depthTest = !scanning;
      entry.material.uniforms.uScan.value = scanning ? 1 : 0;

      entry.footRing.rotation.z += dt * 0.8;
      entry.footRingMat.opacity = 0.42 * opacity + (scanning ? 0.2 : 0);
      entry.glowMat.opacity = 0.22 * opacity + (scanning ? 0.2 : 0);
      entry.coreMaterial.opacity = 0.6 + Math.sin(t * 3 + entry.walkPhase) * 0.2;

      const healthFrac = clamp(view.health / MAX_HEALTH, 0, 1);
      entry.barFill.scale.x = 1.34 * healthFrac;
      entry.barFill.position.x = -(1.34 * (1 - healthFrac)) / 2;
      entry.barFillMat.color.set(healthFrac < 0.3 ? '#ff4d6d' : entry.color);

      const dist = cameraPos.distanceTo(entry.group.position);
      const labelFade = clamp(1.35 - dist / 70, 0, 1);
      entry.labelMat.opacity = 0.85 * labelFade;
      entry.barBgMat.opacity = 0.65 * labelFade;
      entry.barFillMat.opacity = 0.95 * labelFade;
      entry.label.visible = labelFade > 0.02;
      entry.barBg.visible = labelFade > 0.02;
      entry.barFill.visible = labelFade > 0.02;

      this.updateTrail(entry, serverNow, pose.cycle, cameraPos);
      entry.lastHealth = view.health;
    }

    // Cleanup entries for players who are no longer in the roster AND gone from views.
    for (const id of [...this.entries.keys()]) {
      if (!viewMap.has(id) && this.roster.size > 0 && !this.roster.has(id)) {
        const e = this.entries.get(id);
        if (e && !e.dying) this.removeEntry(id);
      }
    }
  }

  private updateTrail(entry: GhostEntry, serverNow: number, cycle: number, cameraPos: THREE.Vector3): void {
    if (!entry.loop || entry.group.position.distanceTo(cameraPos) > 65) {
      entry.trail.visible = false;
      return;
    }
    const loop = entry.loop;
    const cycleStart = loop.startTime + cycle * loop.durationMs;
    const points = entry.trailPositions;
    const count = points.length / 3;
    // Two loops of points because the trail uses points behind the current time.
    const head = loopPoseAt(loop, serverNow);
    for (let i = 0; i < count; i++) {
      const tt = serverNow - i * 55;
      if (tt < cycleStart) {
        // Collapse remaining trail behind the cycle boundary.
        for (let j = i; j < count; j++) {
          points[j * 3] = head.x;
          points[j * 3 + 1] = head.y + 1.0;
          points[j * 3 + 2] = head.z;
        }
        break;
      }
      const p = loopPoseAt(loop, tt);
      points[i * 3] = p.x;
      points[i * 3 + 1] = p.y + 1.0;
      points[i * 3 + 2] = p.z;
    }
    const attr = entry.trail.geometry.getAttribute('position') as THREE.BufferAttribute;
    attr.needsUpdate = true;
    entry.trail.geometry.setDrawRange(0, count);
    entry.trail.visible = entry.group.visible && this.debugVisible;
  }

  setDebugVisible(v: boolean): void {
    this.debugVisible = v;
    for (const e of this.entries.values()) {
      e.group.visible = v && !e.hidden;
      e.trail.visible = v && !e.hidden && !e.dying;
    }
  }

  flashHit(id: string): void {
    const e = this.entries.get(id);
    if (e) e.flash = 1;
  }

  startDeath(id: string): void {
    const e = this.entries.get(id);
    if (!e || e.dying) return;
    e.dying = true;
    e.deathT = 0;
    e.pendingLoop = null;
    e.trail.visible = false;
  }

  reveal(playerIds: string[], untilServerTime: number): void {
    for (const id of playerIds) {
      const e = this.entries.get(id);
      if (e) e.revealUntil = untilServerTime;
    }
  }

  getPose(id: string, serverNow: number): { x: number; y: number; z: number } | null {
    const e = this.entries.get(id);
    if (!e || !e.loop || e.dying) return null;
    if (serverNow + 4 < e.loop.startTime) return null;
    const p = loopPoseAt(e.loop, serverNow);
    return { x: p.x, y: p.y, z: p.z };
  }

  removePlayer(id: string): void {
    this.removeEntry(id);
  }

  private removeEntry(id: string): void {
    const e = this.entries.get(id);
    if (!e) return;
    this.scene.remove(e.group);
    this.scene.remove(e.trail);
    e.material.dispose();
    e.coreMaterial.dispose();
    e.footRingMat.dispose();
    e.glowMat.dispose();
    e.labelMat.dispose();
    if (e.labelMat.map) e.labelMat.map.dispose();
    e.barBgMat.dispose();
    e.barFillMat.dispose();
    e.trailMat.dispose();
    e.trail.geometry.dispose();
    this.entries.delete(id);
  }

  clear(): void {
    for (const id of [...this.entries.keys()]) this.removeEntry(id);
  }

  dispose(): void {
    this.clear();
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        /* ignore */
      }
    }
    this.disposables = [];
    this.glowTex.dispose();
    this.white.dispose();
  }
}
