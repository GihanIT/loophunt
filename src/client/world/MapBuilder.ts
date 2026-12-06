import * as THREE from 'three';
import { BEACONS } from '@shared/constants';
import type { BlockStyle, MapDefinition, JumpPad } from '@shared/maps/types';
import type { BeaconState } from '@shared/types';
import type { QualityProfile } from '../core/Renderer';
import { MaterialLibrary, makeGlowTexture, makeTextSprite } from './Materials';

interface BeaconVisual {
  group: THREE.Group;
  ring: THREE.Mesh;
  ring2: THREE.Mesh;
  column: THREE.Mesh;
  core: THREE.Mesh;
  label: THREE.Sprite;
  active: boolean;
  claimed: boolean;
  phase: number;
}

interface JumpPadVisual {
  pad: JumpPad;
  group: THREE.Group;
  disc: THREE.Mesh;
  ring: THREE.Mesh;
  chevrons: THREE.Mesh[];
  column: THREE.Mesh;
  phase: number;
}

interface ParticleField {
  points: THREE.Points;
  positions: Float32Array;
  speeds: Float32Array;
  kind: 'embers' | 'snow' | 'dust';
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
}

export class MapBuilder {
  readonly root = new THREE.Group();
  map: MapDefinition;
  private materials = new MaterialLibrary();
  private profile: QualityProfile;
  private glow = makeGlowTexture(128);
  private disposables: { dispose: () => void }[] = [];
  private animatedRings: { mesh: THREE.Object3D; speed: number; axis: 'x' | 'y' | 'z' }[] = [];
  private beacons: BeaconVisual[] = [];
  private jumpPads: JumpPadVisual[] = [];
  private particles: ParticleField[] = [];
  private elapsed = 0;
  private coreGlow: THREE.Sprite | null = null;
  private planet: THREE.Mesh | null = null;
  private starfield: THREE.Points | null = null;

  constructor(map: MapDefinition, profile: QualityProfile) {
    this.map = map;
    this.profile = profile;
    this.build();
  }

  private track<T extends { dispose: () => void }>(obj: T): T {
    this.disposables.push(obj);
    return obj;
  }

  private build(): void {
    this.buildBlocks();
    this.buildLighting();
    this.buildSky();
    this.buildBeacons();
    this.buildJumpPads();
    this.buildParticles();
    if (this.map.id === 'neon-foundry') this.buildFoundryDecor();
    if (this.map.id === 'orbital-rift') this.buildOrbitalDecor();
    if (this.map.id === 'cryo-vault') this.buildCryoDecor();
  }

  // ---------------------------------------------------------------- geometry

  private buildBlocks(): void {
    const grouped = new Map<string, typeof this.map.blocks>();
    for (const b of this.map.blocks) {
      const key = `${b.style}|${b.solid ? 's' : 'd'}`;
      const arr = grouped.get(key) ?? [];
      arr.push(b);
      grouped.set(key, arr);
    }
    const box = this.track(new THREE.BoxGeometry(1, 1, 1));
    const dummy = new THREE.Object3D();
    for (const [key, list] of grouped) {
      const [style, solidFlag] = key.split('|') as [BlockStyle, string];
      const material = this.materials.get(style);
      const mesh = new THREE.InstancedMesh(box, material, list.length);
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        dummy.position.set(b.x, b.y, b.z);
        dummy.rotation.set(0, b.yaw ?? 0, 0);
        dummy.scale.set(b.w, b.h, b.d);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      const emissive = this.materials.isEmissive(style);
      mesh.castShadow = this.profile.shadows && solidFlag === 's' && !emissive && style !== 'glass';
      mesh.receiveShadow = this.profile.shadows && !emissive && style !== 'glass';
      mesh.name = `blocks-${key}`;
      this.root.add(mesh);
    }
  }

  private buildLighting(): void {
    const theme = this.map.theme;
    const hemi = new THREE.HemisphereLight(theme.skyBottom, 0x111822, theme.ambientIntensity);
    this.root.add(hemi);
    const ambient = new THREE.AmbientLight(theme.ambientColor, 0.32);
    this.root.add(ambient);
    const fill = new THREE.DirectionalLight(theme.accent, 0.35);
    fill.position.set(-40, 22, -30);
    this.root.add(fill);

    const sun = new THREE.DirectionalLight(theme.sunColor, theme.sunIntensity);
    sun.position.set(34, 58, 26);
    sun.target.position.set(0, 0, 0);
    if (this.profile.shadows) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(this.profile.shadowMapSize, this.profile.shadowMapSize);
      const cam = sun.shadow.camera;
      cam.left = -46;
      cam.right = 46;
      cam.top = 46;
      cam.bottom = -46;
      cam.near = 1;
      cam.far = 140;
      sun.shadow.bias = -0.0006;
      sun.shadow.normalBias = 0.03;
    }
    this.root.add(sun);
    this.root.add(sun.target);

    // Focus lights around the map's centrepiece.
    const accent = new THREE.PointLight(theme.accent, 42, 28, 1.7);
    accent.position.set(0, this.map.id === 'cryo-vault' ? 7 : 6, 0);
    this.root.add(accent);
    if (this.map.id !== 'cryo-vault') {
      const accent2 = new THREE.PointLight(theme.accent2, 24, 22, 1.7);
      accent2.position.set(this.map.id === 'neon-foundry' ? -18 : 18, 5, this.map.id === 'neon-foundry' ? 10 : -10);
      this.root.add(accent2);
    }
  }

  // --------------------------------------------------------------------- sky

  private buildSky(): void {
    const theme = this.map.theme;
    const geo = this.track(new THREE.SphereGeometry(300, 32, 16));
    const mat = this.track(
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          top: { value: new THREE.Color(theme.skyTop) },
          bottom: { value: new THREE.Color(theme.skyBottom) },
          accent: { value: new THREE.Color(theme.accent2) },
          time: { value: 0 },
        },
        vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec3 vPos;
          uniform vec3 top; uniform vec3 bottom; uniform vec3 accent; uniform float time;
          float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
          void main(){
            vec3 dir = normalize(vPos);
            float h = smoothstep(-0.15, 0.75, dir.y * 0.5 + 0.5);
            vec3 col = mix(bottom, top, h);
            float glow = pow(max(0.0, 1.0 - abs(dir.y) * 2.2), 3.0);
            col += accent * glow * 0.06;
            vec2 grid = floor(dir.xz * 140.0 + vec2(time * 0.02, 0.0));
            col += accent * 0.014 * step(0.985, hash(grid));
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    );
    const dome = new THREE.Mesh(geo, mat);
    dome.name = 'sky-dome';
    this.root.add(dome);
    this.animatedRings.push({ mesh: dome, speed: 0, axis: 'y' });

    if (this.map.extras.starfield) {
      const count = Math.floor(2400 * Math.max(0.4, this.profile.particleScale));
      const pos = new Float32Array(count * 3);
      const colors = new Float32Array(count * 3);
      const c = new THREE.Color();
      for (let i = 0; i < count; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const r = 260;
        pos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
        pos[i * 3 + 1] = Math.abs(Math.cos(phi)) * r;
        pos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
        c.setHSL(0.55 + Math.random() * 0.12, 0.35, 0.72 + Math.random() * 0.28);
        colors[i * 3] = c.r;
        colors[i * 3 + 1] = c.g;
        colors[i * 3 + 2] = c.b;
      }
      const g = this.track(new THREE.BufferGeometry());
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      const m = this.track(
        new THREE.PointsMaterial({
          size: 1.15,
          sizeAttenuation: false,
          vertexColors: true,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
          fog: false,
          toneMapped: false,
        }),
      );
      this.starfield = new THREE.Points(g, m);
      this.starfield.frustumCulled = false;
      this.root.add(this.starfield);
    }

    if (this.map.extras.planet) {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 512;
      const ctx = canvas.getContext('2d')!;
      const grad = ctx.createLinearGradient(0, 0, 0, 512);
      grad.addColorStop(0, '#1a2b58');
      grad.addColorStop(0.35, '#415f9a');
      grad.addColorStop(0.5, '#7d94c9');
      grad.addColorStop(0.62, '#3e4f86');
      grad.addColorStop(0.78, '#223563');
      grad.addColorStop(1, '#101b39');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1024, 512);
      for (let i = 0; i < 160; i++) {
        const y = Math.random() * 512;
        const h = 2 + Math.random() * 18;
        ctx.fillStyle = `rgba(${120 + Math.random() * 80}, ${160 + Math.random() * 60}, 255, ${0.02 + Math.random() * 0.08})`;
        ctx.fillRect(0, y, 1024, h);
      }
      const tex = this.track(new THREE.CanvasTexture(canvas));
      tex.colorSpace = THREE.SRGBColorSpace;
      const geo2 = this.track(new THREE.SphereGeometry(110, 48, 32));
      const mat2 = this.track(
        new THREE.MeshBasicMaterial({ map: tex, fog: false, toneMapped: false }),
      );
      this.planet = new THREE.Mesh(geo2, mat2);
      this.planet.position.set(-40, 34, -230);
      this.planet.rotation.z = 0.3;
      this.root.add(this.planet);
      // Faint atmospheric halo.
      const haloMat = this.track(
        new THREE.SpriteMaterial({
          map: this.glow,
          color: 0x5b8cff,
          transparent: true,
          opacity: 0.32,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
        }),
      );
      const halo = new THREE.Sprite(haloMat);
      halo.scale.set(320, 320, 1);
      halo.position.copy(this.planet.position);
      this.root.add(halo);
    }
  }

  // ---------------------------------------------------------------- beacons

  private buildBeacons(): void {
    const accent = new THREE.Color(this.map.theme.accent);
    this.map.beaconSlots.forEach((slot, i) => {
      const group = new THREE.Group();
      group.position.set(slot.x, slot.y + 0.03, slot.z);

      const ringGeo = this.track(new THREE.RingGeometry(1.25, 1.95, 40));
      const ringMat = this.track(
        new THREE.MeshBasicMaterial({
          color: accent,
          transparent: true,
          opacity: 0.55,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = -Math.PI / 2;
      group.add(ring);

      const ring2Geo = this.track(new THREE.RingGeometry(0.55, 0.72, 32));
      const ring2Mat = this.track(
        new THREE.MeshBasicMaterial({
          color: accent,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      const ring2 = new THREE.Mesh(ring2Geo, ring2Mat);
      ring2.rotation.x = -Math.PI / 2;
      ring2.position.y = 0.02;
      group.add(ring2);

      const colGeo = this.track(new THREE.CylinderGeometry(1.5, 1.75, 3.4, 28, 1, true));
      const colMat = this.track(
        new THREE.MeshBasicMaterial({
          color: accent,
          transparent: true,
          opacity: 0.1,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      const column = new THREE.Mesh(colGeo, colMat);
      column.position.y = 1.7;
      group.add(column);

      const coreGeo = this.track(new THREE.IcosahedronGeometry(0.26, 0));
      const coreMat = this.track(
        new THREE.MeshBasicMaterial({ color: 0xd9fbff, toneMapped: false, transparent: true, opacity: 0.9 }),
      );
      const core = new THREE.Mesh(coreGeo, coreMat);
      core.position.y = 1.5;
      group.add(core);

      const label = makeTextSprite('BEACON', '#bfefff', { sub: 'TEMPORAL SYNC' });
      this.disposables.push(label.material as THREE.SpriteMaterial);
      if ((label.material as THREE.SpriteMaterial).map) this.disposables.push((label.material as THREE.SpriteMaterial).map!);
      label.position.y = 3.0;
      label.scale.set(1.9, 0.5, 1);
      label.material.opacity = 0;
      group.add(label);

      this.root.add(group);
      this.beacons.push({
        group,
        ring,
        ring2,
        column,
        core,
        label,
        active: i < BEACONS.activeCount,
        claimed: false,
        phase: Math.random() * Math.PI * 2,
      });
    });
  }

  setBeacons(states: BeaconState[] | null): void {
    if (!states) {
      for (const b of this.beacons) {
        b.active = false;
        b.claimed = false;
      }
      return;
    }
    states.forEach((st, i) => {
      const vis = this.beacons[i];
      if (!vis) return;
      vis.active = st.active;
      vis.claimed = st.claimedByYou;
    });
  }

  // -------------------------------------------------------------- jump pads

  private buildJumpPads(): void {
    for (const pad of this.map.jumpPads) {
      const group = new THREE.Group();
      group.position.set(pad.x, pad.y + 0.02, pad.z);
      const color = new THREE.Color(pad.color);
      const discGeo = this.track(new THREE.CylinderGeometry(pad.radius + 0.45, pad.radius + 0.55, 0.08, 28));
      const discMat = this.track(
        new THREE.MeshStandardMaterial({
          color: 0x0a1018,
          emissive: color,
          emissiveIntensity: 1.1,
          metalness: 0.6,
          roughness: 0.3,
          toneMapped: false,
        }),
      );
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.y = 0.02;
      group.add(disc);

      const ringGeo = this.track(new THREE.TorusGeometry(pad.radius + 0.2, 0.055, 8, 36));
      const ringMat = this.track(
        new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 0.95 }),
      );
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.1;
      group.add(ring);

      const chevrons: THREE.Mesh[] = [];
      const chevGeo = this.track(new THREE.ConeGeometry(0.22, 0.55, 4, 1, true));
      const chevMat = this.track(
        new THREE.MeshBasicMaterial({
          color: 0xdff9ff,
          transparent: true,
          opacity: 0.6,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(chevGeo, chevMat);
        c.rotation.x = Math.PI;
        c.position.y = 0.4 + i * 0.45;
        chevrons.push(c);
        group.add(c);
      }

      const colGeo = this.track(new THREE.CylinderGeometry(pad.radius * 0.8, pad.radius, 3.2, 20, 1, true));
      const colMat = this.track(
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.06,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      const column = new THREE.Mesh(colGeo, colMat);
      column.position.y = 1.6;
      group.add(column);

      this.root.add(group);
      this.jumpPads.push({ pad, group, disc, ring, chevrons, column, phase: Math.random() * 6 });
    }
  }

  // ---------------------------------------------------------------- particles

  private buildParticles(): void {
    const scale = Math.max(0.3, this.profile.particleScale);
    const b = this.map.bounds;
    const kinds: ParticleField['kind'][] = [];
    if (this.map.extras.embers) kinds.push('embers');
    if (this.map.extras.snow) kinds.push('snow');
    if (this.map.extras.starfield) kinds.push('dust');

    for (const kind of kinds) {
      const count = Math.floor((kind === 'snow' ? 480 : 260) * scale) + 40;
      const positions = new Float32Array(count * 3);
      const speeds = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        positions[i * 3] = b.minX + 1 + Math.random() * (b.maxX - b.minX - 2);
        positions[i * 3 + 1] = Math.random() * 9 + 0.2;
        positions[i * 3 + 2] = b.minZ + 1 + Math.random() * (b.maxZ - b.minZ - 2);
        speeds[i] = 0.2 + Math.random() * 0.8;
      }
      const geo = this.track(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const color = kind === 'embers' ? 0xff8a3a : kind === 'snow' ? 0xd8f3ff : 0x7f9cff;
      const mat = this.track(
        new THREE.PointsMaterial({
          color,
          size: kind === 'snow' ? 0.055 : kind === 'embers' ? 0.07 : 0.045,
          transparent: true,
          opacity: kind === 'snow' ? 0.55 : 0.5,
          depthWrite: false,
          blending: kind === 'snow' ? THREE.NormalBlending : THREE.AdditiveBlending,
          sizeAttenuation: true,
          toneMapped: false,
        }),
      );
      const points = new THREE.Points(geo, mat);
      points.frustumCulled = false;
      this.root.add(points);
      this.particles.push({ points, positions, speeds, kind, bounds: b });
    }
  }

  // -------------------------------------------------------------- map dressing

  private buildFoundryDecor(): void {
    const accent = new THREE.Color(this.map.theme.accent);
    const orange = new THREE.Color(this.map.theme.accent2);
    const ringGeo = this.track(new THREE.TorusGeometry(4.6, 0.075, 8, 64));
    for (let i = 0; i < 3; i++) {
      const mat = this.track(
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? accent : orange,
          toneMapped: false,
          transparent: true,
          opacity: 0.9,
        }),
      );
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.position.y = 1.6 + i * 2.3;
      ring.rotation.x = Math.PI / 2;
      this.root.add(ring);
      this.animatedRings.push({ mesh: ring, speed: 0.22 + i * 0.07, axis: 'y' });
    }
    const reactorShellMat = this.track(
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const reactorShell = new THREE.Mesh(this.track(new THREE.BoxGeometry(7.15, 8.5, 7.15)), reactorShellMat);
    reactorShell.position.y = 4.6;
    this.root.add(reactorShell);
    const coreBeacon = new THREE.Mesh(
      this.track(new THREE.CylinderGeometry(0.7, 1.1, 3.2, 20, 1, true)),
      this.track(new THREE.MeshBasicMaterial({ color: 0xd8fdff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })),
    );
    coreBeacon.position.y = 9.4;
    this.root.add(coreBeacon);
    const glowMat = this.track(
      new THREE.SpriteMaterial({
        map: this.glow,
        color: accent,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.coreGlow = new THREE.Sprite(glowMat);
    this.coreGlow.position.set(0, 4.6, 0);
    this.coreGlow.scale.set(9, 11, 1);
    this.root.add(this.coreGlow);

    // Central energy column and floor ring.
    const columnMat = this.track(
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.075,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const column = new THREE.Mesh(this.track(new THREE.CylinderGeometry(2.5, 3.0, 8.2, 28, 1, true)), columnMat);
    column.position.y = 4.5;
    this.root.add(column);
    const coreMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0xbafcff,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const core = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.55, 0.8, 7.4, 20, 1, true)), coreMat);
    core.position.y = 4.4;
    this.root.add(core);
    const floorRingMat = this.track(
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const floorRing = new THREE.Mesh(this.track(new THREE.RingGeometry(8.6, 8.78, 80)), floorRingMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.43;
    this.root.add(floorRing);
    const floorRing2 = new THREE.Mesh(this.track(new THREE.RingGeometry(6.2, 6.3, 64)), floorRingMat);
    floorRing2.rotation.x = -Math.PI / 2;
    floorRing2.position.y = 0.43;
    this.root.add(floorRing2);

    // Wall holo panels and catwalk hazard lamps.
    const panelMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0xffb066, transparent: true, opacity: 0.55, toneMapped: false }),
    );
    for (const x of [-16, 0, 16]) {
      for (const z of [-29.35, 29.35]) {
        const panel = new THREE.Mesh(this.track(new THREE.BoxGeometry(3.6, 1.6, 0.08)), panelMat);
        panel.position.set(x, 5.4, z);
        this.root.add(panel);
        const panel2 = new THREE.Mesh(this.track(new THREE.BoxGeometry(3.6, 1.6, 0.08)), panelMat);
        panel2.position.set(x, 5.4, -z);
        this.root.add(panel2);
      }
    }
    const hazardLampMat = this.track(new THREE.MeshBasicMaterial({ color: 0xffb066, toneMapped: false }));
    const hazardLampGeo = this.track(new THREE.SphereGeometry(0.09, 8, 6));
    const hazardLamps = new THREE.InstancedMesh(hazardLampGeo, hazardLampMat, 18);
    const lampDummy = new THREE.Object3D();
    let lampIdx = 0;
    for (let x = -24; x <= 24; x += 6) {
      for (const z of [-21.7, 21.7]) {
        if (lampIdx >= 18) break;
        lampDummy.position.set(x, 3.7, z);
        lampDummy.scale.setScalar(1);
        lampDummy.updateMatrix();
        hazardLamps.setMatrixAt(lampIdx++, lampDummy.matrix);
      }
    }
    hazardLamps.count = lampIdx;
    hazardLamps.instanceMatrix.needsUpdate = true;
    hazardLamps.computeBoundingSphere();
    this.root.add(hazardLamps);
    // Under-catwalk light strips and local fill lights.
    const underStripMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x8fe9ff, transparent: true, opacity: 0.4, toneMapped: false }),
    );
    for (const z of [-19, 19]) {
      for (let x = -24; x <= 24; x += 12) {
        const strip = new THREE.Mesh(this.track(new THREE.BoxGeometry(10, 0.06, 0.12)), underStripMat);
        strip.position.set(x, 3.17, z);
        this.root.add(strip);
      }
    }
    const northLight = new THREE.PointLight(0x9fdcff, 30, 24, 1.8);
    northLight.position.set(0, 2.8, -17);
    this.root.add(northLight);
    const southLight = new THREE.PointLight(0xffa060, 26, 22, 1.8);
    southLight.position.set(0, 2.8, 17);
    this.root.add(southLight);
    const crane = new THREE.Mesh(this.track(new THREE.BoxGeometry(40, 0.5, 1.1)), this.materials.get('darkMetal'));
    crane.position.set(0, 10.7, 0);
    this.root.add(crane);
    const crane2 = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.5, 6.4, 0.5)), this.materials.get('darkMetal'));
    crane2.position.set(0, 7.6, 0);
    this.root.add(crane2);

    // Pipes running around the walls.
    const pipeGeo = this.track(new THREE.CylinderGeometry(0.17, 0.17, 1, 10));
    const pipeMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x3a4855, metalness: 0.85, roughness: 0.3 }),
    );
    const pipeMesh = new THREE.InstancedMesh(pipeGeo, pipeMat, 26);
    const dummy = new THREE.Object3D();
    let pi = 0;
    const addPipe = (x: number, y: number, z: number, len: number, axis: 'x' | 'z') => {
      dummy.position.set(x, y, z);
      dummy.rotation.set(axis === 'x' ? 0 : Math.PI / 2, 0, axis === 'x' ? Math.PI / 2 : 0);
      dummy.scale.set(1, len, 1);
      dummy.updateMatrix();
      pipeMesh.setMatrixAt(pi++, dummy.matrix);
    };
    for (const z of [-28.4, 28.4]) {
      addPipe(-15, 7.2, z, 22, 'x');
      addPipe(15, 7.6, z, 22, 'x');
    }
    for (const x of [-28.4, 28.4]) {
      addPipe(x, 6.8, -14, 20, 'z');
      addPipe(x, 7.1, 15, 20, 'z');
    }
    dummy.position.set(0, 0, 0);
    pipeMesh.count = pi;
    pipeMesh.instanceMatrix.needsUpdate = true;
    pipeMesh.computeBoundingSphere();
    pipeMesh.castShadow = this.profile.shadows;
    this.root.add(pipeMesh);

    // Catwalk support legs.
    const legGeo = this.track(new THREE.BoxGeometry(0.22, 3.2, 0.22));
    const legMat = this.track(new THREE.MeshStandardMaterial({ color: 0x232d36, metalness: 0.7, roughness: 0.4 }));
    const legs = new THREE.InstancedMesh(legGeo, legMat, 12);
    let li = 0;
    for (const z of [-18.6, 18.6]) {
      for (const x of [-20, -10, 10, 20]) {
        dummy.position.set(x, 1.6, z + (z > 0 ? -2.2 : 2.2));
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        legs.setMatrixAt(li++, dummy.matrix);
      }
    }
    legs.count = li;
    legs.instanceMatrix.needsUpdate = true;
    legs.computeBoundingSphere();
    this.root.add(legs);

    // Hanging warning lamps.
    const lampGeo = this.track(new THREE.SphereGeometry(0.16, 10, 8));
    const lampMat = this.track(new THREE.MeshBasicMaterial({ color: 0xff9a4a, toneMapped: false }));
    const lamps = new THREE.InstancedMesh(lampGeo, lampMat, 10);
    let lpi = 0;
    for (const [x, z] of [
      [-24, -24],
      [24, -24],
      [-24, 24],
      [24, 24],
      [0, -26],
      [0, 26],
      [-26, 0],
      [26, 0],
    ]) {
      dummy.position.set(x, 10.4, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lamps.setMatrixAt(lpi++, dummy.matrix);
    }
    lamps.count = lpi;
    lamps.instanceMatrix.needsUpdate = true;
    lamps.computeBoundingSphere();
    this.root.add(lamps);
  }

  private buildOrbitalDecor(): void {
    const accent = new THREE.Color(this.map.theme.accent);
    const violet = new THREE.Color(this.map.theme.accent2);
    const ringGeo = this.track(new THREE.TorusGeometry(5.2, 0.06, 8, 64));
    for (let i = 0; i < 3; i++) {
      const mat = this.track(
        new THREE.MeshBasicMaterial({
          color: i === 1 ? violet : accent,
          transparent: true,
          opacity: 0.8,
          toneMapped: false,
        }),
      );
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.position.y = 2.1 + i * 1.5;
      ring.rotation.x = Math.PI / 2 + (i - 1) * 0.18;
      this.root.add(ring);
      this.animatedRings.push({ mesh: ring, speed: (i % 2 === 0 ? 1 : -1) * (0.15 + i * 0.06), axis: 'z' });
    }
    const glowMat = this.track(
      new THREE.SpriteMaterial({
        map: this.glow,
        color: violet,
        transparent: true,
        opacity: 0.4,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const halo = new THREE.Sprite(glowMat);
    halo.position.set(0, 3.5, 0);
    halo.scale.set(10, 10, 1);
    this.root.add(halo);

    // Floor navigation inlays — readable lanes even at the lowest graphics profile.
    const laneGeo = this.track(new THREE.BoxGeometry(0.16, 0.02, 12));
    const laneMat = this.track(
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.32,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    for (let i = 0; i < 4; i++) {
      const lane = new THREE.Mesh(laneGeo, laneMat);
      const angle = (i * Math.PI) / 2;
      lane.position.set(Math.sin(angle) * 17, 0.03, Math.cos(angle) * 17);
      lane.rotation.y = angle;
      this.root.add(lane);
    }
    const floorRingGeo = this.track(new THREE.RingGeometry(9.9, 10.06, 72));
    const floorRingMat = this.track(
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.4,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const floorRing = new THREE.Mesh(floorRingGeo, floorRingMat);
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.03;
    this.root.add(floorRing);
    const floorRing2 = new THREE.Mesh(floorRingGeo, floorRingMat);
    floorRing2.rotation.x = -Math.PI / 2;
    floorRing2.position.y = 0.03;
    floorRing2.scale.setScalar(2.7);
    this.root.add(floorRing2);

    // A second celestial body so the view through the south-east glass has scale.
    const moonGeo = this.track(new THREE.SphereGeometry(26, 32, 24));
    const moonMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x6f8ab8, fog: false, toneMapped: false }),
    );
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(128, 34, 118);
    this.root.add(moon);
    const moonHaloMat = this.track(
      new THREE.SpriteMaterial({
        map: this.glow,
        color: 0x8fb8ff,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    const moonHalo = new THREE.Sprite(moonHaloMat);
    moonHalo.position.copy(moon.position);
    moonHalo.scale.set(120, 120, 1);
    this.root.add(moonHalo);
    const moonRingMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x92b8ff,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    );
    const moonRing = new THREE.Mesh(this.track(new THREE.TorusGeometry(38, 0.7, 6, 80)), moonRingMat);
    moonRing.position.copy(moon.position);
    moonRing.rotation.set(1.25, 0.25, 0.15);
    this.root.add(moonRing);

    // Under-platform detailing so the tower undersides do not read as black voids.
    const underMat = this.track(
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.5,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const underGeoX = this.track(new THREE.BoxGeometry(9.3, 0.05, 0.1));
    const underGeoZ = this.track(new THREE.BoxGeometry(0.1, 0.05, 9.3));
    const bandGeo = this.track(new THREE.BoxGeometry(0.07, 5.6, 0.07));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = sx * 23;
        const cz = sz * 23;
        for (const dz of [-4.7, 4.7]) {
          const strip = new THREE.Mesh(underGeoX, underMat);
          strip.position.set(cx, 5.7, cz + dz);
          this.root.add(strip);
        }
        for (const dx of [-4.7, 4.7]) {
          const strip = new THREE.Mesh(underGeoZ, underMat);
          strip.position.set(cx + dx, 5.7, cz);
          this.root.add(strip);
        }
        for (const bx of [-0.72, 0.72]) {
          for (const bz of [-0.72, 0.72]) {
            const band = new THREE.Mesh(bandGeo, underMat);
            band.position.set(cx + bx, 2.9, cz + bz);
            this.root.add(band);
          }
        }
      }
    }

    // Station trusses overhead give the arena a sense of enclosure and scale.
    const trussMat = this.materials.get('darkMetal');
    const trussGeoZ = this.track(new THREE.BoxGeometry(0.35, 0.4, 58));
    const trussGeoX = this.track(new THREE.BoxGeometry(58, 0.4, 0.35));
    const lightNodeMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x8fe9ff, toneMapped: false }),
    );
    const nodeGeo = this.track(new THREE.SphereGeometry(0.12, 8, 6));
    for (const z of [-16, 0, 16]) {
      const truss = new THREE.Mesh(trussGeoX, trussMat);
      truss.position.set(0, 12.6, z);
      this.root.add(truss);
      for (const x of [-20, -10, 10, 20]) {
        const node = new THREE.Mesh(nodeGeo, lightNodeMat);
        node.position.set(x, 12.3, z);
        this.root.add(node);
      }
    }
    for (const x of [-18, 18]) {
      const truss = new THREE.Mesh(trussGeoZ, trussMat);
      truss.position.set(x, 13.4, 0);
      this.root.add(truss);
    }

    // Hovering command ring above the dais.
    const commandRingMat = this.track(
      new THREE.MeshBasicMaterial({
        color: violet,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const commandRing = new THREE.Mesh(this.track(new THREE.TorusGeometry(11, 0.08, 6, 90)), commandRingMat);
    commandRing.position.set(0, 10.2, 0);
    commandRing.rotation.x = Math.PI / 2;
    this.root.add(commandRing);
    this.animatedRings.push({ mesh: commandRing, speed: 0.05, axis: 'y' });

    // Horizontal window rails.
    const railMat = this.track(new THREE.MeshStandardMaterial({ color: 0x223041, metalness: 0.7, roughness: 0.35 }));
    const railGeoX = this.track(new THREE.BoxGeometry(58, 0.22, 0.22));
    const railGeoZ = this.track(new THREE.BoxGeometry(0.22, 0.22, 58));
    for (const y of [3.2, 10.4]) {
      for (const z of [-31.3, 31.3]) {
        const rail = new THREE.Mesh(railGeoX, railMat);
        rail.position.set(0, y, z);
        this.root.add(rail);
      }
      for (const x of [-31.3, 31.3]) {
        const rail = new THREE.Mesh(railGeoZ, railMat);
        rail.position.set(x, y, 0);
        this.root.add(rail);
      }
    }

    // Glass frame pillars around the hull.
    const frameGeo = this.track(new THREE.BoxGeometry(0.4, 16, 0.4));
    const frameMat = this.track(new THREE.MeshStandardMaterial({ color: 0x1a2433, metalness: 0.8, roughness: 0.35 }));
    const frames = new THREE.InstancedMesh(frameGeo, frameMat, 24);
    const dummy = new THREE.Object3D();
    let fi = 0;
    for (let i = -3; i <= 3; i++) {
      const p = i * 9;
      dummy.position.set(p, 8, -31.4);
      dummy.scale.set(1, 1, 1);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      frames.setMatrixAt(fi++, dummy.matrix);
      dummy.position.set(p, 8, 31.4);
      dummy.updateMatrix();
      frames.setMatrixAt(fi++, dummy.matrix);
      dummy.position.set(-31.4, 8, p);
      dummy.updateMatrix();
      frames.setMatrixAt(fi++, dummy.matrix);
      dummy.position.set(31.4, 8, p);
      dummy.updateMatrix();
      frames.setMatrixAt(fi++, dummy.matrix);
    }
    frames.count = fi;
    frames.instanceMatrix.needsUpdate = true;
    frames.computeBoundingSphere();
    this.root.add(frames);

  }

  private buildCryoDecor(): void {
    const accent = new THREE.Color(this.map.theme.accent);
    const glowMat = this.track(
      new THREE.SpriteMaterial({
        map: this.glow,
        color: accent,
        transparent: true,
        opacity: 0.4,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    const coreGlow = new THREE.Sprite(glowMat);
    coreGlow.position.set(0, 4.5, 0);
    coreGlow.scale.set(7, 9, 1);
    this.root.add(coreGlow);
    this.coreGlow = coreGlow;

    const ringGeo = this.track(new THREE.TorusGeometry(3.0, 0.05, 6, 48));
    for (let i = 0; i < 2; i++) {
      const mat = this.track(
        new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.7, toneMapped: false }),
      );
      const ring = new THREE.Mesh(ringGeo, mat);
      ring.position.y = 2.2 + i * 2.1;
      ring.rotation.x = Math.PI / 2;
      this.root.add(ring);
      this.animatedRings.push({ mesh: ring, speed: 0.18 + i * 0.1, axis: 'y' });
    }

    // Refit the central reactor into a readable energy core.
    const coreShellMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x9fe8ff,
        transparent: true,
        opacity: 0.22,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const coreShell = new THREE.Mesh(this.track(new THREE.CylinderGeometry(2.05, 2.4, 6.3, 24, 1, true)), coreShellMat);
    coreShell.position.y = 3.2;
    this.root.add(coreShell);
    const coreBeamMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0xe6fdff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }),
    );
    const coreBeam = new THREE.Mesh(this.track(new THREE.CylinderGeometry(0.45, 0.7, 6.4, 18, 1, true)), coreBeamMat);
    coreBeam.position.y = 3.2;
    this.root.add(coreBeam);
    const coreRingGeo = this.track(new THREE.TorusGeometry(2.7, 0.07, 6, 40));
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(coreRingGeo, coreShellMat);
      ring.position.y = 1.4 + i * 1.9;
      ring.rotation.x = Math.PI / 2;
      this.root.add(ring);
      this.animatedRings.push({ mesh: ring, speed: 0.12 + i * 0.06, axis: 'y' });
    }
    const coreLight = new THREE.PointLight(0x7fe6ff, 36, 15, 1.8);
    coreLight.position.set(0, 3.4, 0);
    this.root.add(coreLight);
    const ceilingLightA = new THREE.PointLight(0xa8e8ff, 24, 18, 1.8);
    ceilingLightA.position.set(0, 8.8, 8);
    this.root.add(ceilingLightA);
    const ceilingLightB = new THREE.PointLight(0xa8e8ff, 24, 18, 1.8);
    ceilingLightB.position.set(0, 8.8, -8);
    this.root.add(ceilingLightB);

    // Cool fill lights make the vault readable without flattening the shadows.
    const vaultLight = new THREE.PointLight(0x8fd8ff, 30, 22, 1.9);
    vaultLight.position.set(0, 8.2, 0);
    this.root.add(vaultLight);
    const labLight = new THREE.PointLight(0x9fdcff, 20, 17, 1.9);
    labLight.position.set(0, 8.6, 13);
    this.root.add(labLight);
    const floorRingMat = this.track(
      new THREE.MeshBasicMaterial({
        color: accent,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    for (const r of [7.3, 9.6]) {
      const ring = new THREE.Mesh(this.track(new THREE.RingGeometry(r, r + 0.12, 64)), floorRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.02;
      this.root.add(ring);
    }
    const wallStripMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0xa8f0ff, transparent: true, opacity: 0.5, toneMapped: false }),
    );
    const baseStripGeo = this.track(new THREE.BoxGeometry(14, 0.07, 0.08));
    for (const z of [-10.15, 10.15]) {
      const base = new THREE.Mesh(baseStripGeo, wallStripMat);
      base.position.set(0, 0.12, z);
      this.root.add(base);
    }
    const baseStripGeoZ = this.track(new THREE.BoxGeometry(0.08, 0.07, 14));
    for (const x of [-10.15, 10.15]) {
      const base = new THREE.Mesh(baseStripGeoZ, wallStripMat);
      base.position.set(x, 0.12, 0);
      this.root.add(base);
    }
    const wallStripGeo = this.track(new THREE.BoxGeometry(0.06, 0.06, 8));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const strip = new THREE.Mesh(wallStripGeo, wallStripMat);
        strip.position.set(sx * 12.5, 8.2, sz * 7.4);
        strip.rotation.y = Math.PI / 2;
        this.root.add(strip);
        const strip2 = new THREE.Mesh(wallStripGeo, wallStripMat);
        strip2.position.set(sx * 7.4, 8.2, sz * 12.5);
        this.root.add(strip2);
      }
    }

    // Ice crystal clusters.
    const crystalGeo = this.track(new THREE.ConeGeometry(0.34, 2.1, 5));
    const crystalMat = this.track(
      new THREE.MeshStandardMaterial({
        color: 0x9fd8f2,
        metalness: 0.15,
        roughness: 0.2,
        emissive: 0x2a7f9f,
        emissiveIntensity: 0.55,
        transparent: true,
        opacity: 0.92,
      }),
    );
    const crystals = new THREE.InstancedMesh(crystalGeo, crystalMat, 60);
    const dummy = new THREE.Object3D();
    const spots: [number, number][] = [
      [-22.5, -10],
      [-22.5, 3],
      [22.5, -8],
      [22.5, 9],
      [-11, -22.5],
      [4, -22.5],
      [-3, 22.5],
      [12, 22.5],
      [-15.8, -15.8],
      [15.8, 15.8],
      [-15.8, 15.8],
      [15.8, -15.8],
      [-19, 15],
      [19, -15],
    ];
    for (let i = 0; i < 60; i++) {
      const spot = spots[i % spots.length];
      dummy.position.set(
        spot[0] + (Math.random() - 0.5) * 2.4,
        0.6 + Math.random() * 0.5,
        spot[1] + (Math.random() - 0.5) * 2.4,
      );
      const s = 0.5 + Math.random() * 1.4;
      dummy.scale.set(s, s * (0.7 + Math.random()), s);
      dummy.rotation.set((Math.random() - 0.5) * 0.4, Math.random() * 3, (Math.random() - 0.5) * 0.4);
      dummy.updateMatrix();
      crystals.setMatrixAt(i, dummy.matrix);
    }
    crystals.instanceMatrix.needsUpdate = true;
    crystals.computeBoundingSphere();
    crystals.castShadow = this.profile.shadows;
    this.root.add(crystals);

    // Cryogenic pods in the corner labs.
    const podGeo = this.track(new THREE.CylinderGeometry(0.62, 0.72, 2.3, 16));
    const podMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x8fb9cc, metalness: 0.5, roughness: 0.25, transparent: true, opacity: 0.45 }),
    );
    const podGlowGeo = this.track(new THREE.CylinderGeometry(0.42, 0.45, 1.9, 12));
    const podGlowMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x7fe3ff, transparent: true, opacity: 0.35, toneMapped: false }),
    );
    for (const [x, z] of [
      [-20, -20],
      [20, -20],
      [-20, 20],
      [20, 20],
      [-20, 10],
      [20, -10],
    ]) {
      const pod = new THREE.Mesh(podGeo, podMat);
      pod.position.set(x, 1.15, z);
      this.root.add(pod);
      const glow = new THREE.Mesh(podGlowGeo, podGlowMat);
      glow.position.set(x, 1.1, z);
      this.root.add(glow);
    }

    // Ceiling light bloom sprites.
    const ceilSpriteMat = this.track(
      new THREE.SpriteMaterial({
        map: this.glow,
        color: 0x9fd8ff,
        transparent: true,
        opacity: 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    for (const z of [-20, -12, -4, 4, 12, 20]) {
      const s = new THREE.Sprite(ceilSpriteMat);
      s.position.set(0, 9.7, z);
      s.scale.set(12, 2.2, 1);
      this.root.add(s);
    }
  }

  // ------------------------------------------------------------------ update

  update(dt: number, timeMs: number, beacons: BeaconState[] | null): void {
    const t = timeMs / 1000;
    this.elapsed += dt;
    for (const r of this.animatedRings) {
      if (r.speed === 0) {
        const mat = (r.mesh as THREE.Mesh).material as THREE.ShaderMaterial;
        if (mat.uniforms?.time) mat.uniforms.time.value = t;
        continue;
      }
      r.mesh.rotation[r.axis] += r.speed * dt;
    }

    if (this.planet) this.planet.rotation.y += dt * 0.004;

    this.setBeacons(beacons);
    for (let i = 0; i < this.beacons.length; i++) {
      const b = this.beacons[i];
      const pulse = 0.65 + Math.sin(t * 2.1 + b.phase) * 0.25;
      const ringMat = b.ring.material as THREE.MeshBasicMaterial;
      const ring2Mat = b.ring2.material as THREE.MeshBasicMaterial;
      const colMat = b.column.material as THREE.MeshBasicMaterial;
      const coreMat = b.core.material as THREE.MeshBasicMaterial;
      if (b.active) {
        ringMat.opacity = 0.45 + pulse * 0.35;
        ring2Mat.opacity = 0.55 + pulse * 0.4;
        colMat.opacity = 0.07 + pulse * 0.05;
        coreMat.opacity = 0.9;
        b.core.rotation.y += dt * 1.4;
        b.core.rotation.x += dt * 0.6;
        b.ring2.scale.setScalar(1 + Math.sin(t * 3 + b.phase) * 0.07);
        b.label.material.opacity = 0.6;
        b.column.visible = true;
      } else {
        ringMat.opacity = 0.1;
        ring2Mat.opacity = 0.18;
        colMat.opacity = 0.02;
        coreMat.opacity = 0.25;
        b.label.material.opacity = 0;
        b.column.visible = false;
      }
      if (b.claimed) {
        ringMat.opacity *= 0.28;
        ring2Mat.opacity *= 0.28;
      }
    }

    for (const p of this.jumpPads) {
      p.phase += dt;
      p.ring.rotation.z += dt * 0.8;
      const pulse = 0.5 + Math.sin(t * 2.4 + p.phase) * 0.5;
      (p.column.material as THREE.MeshBasicMaterial).opacity = 0.03 + pulse * 0.05;
      p.chevrons.forEach((c, i) => {
        c.position.y = 0.4 + ((p.phase * 0.8 + i * 0.45) % 1.35);
        (c.material as THREE.MeshBasicMaterial).opacity = 0.2 + (1 - (c.position.y / 1.8)) * 0.5;
      });
    }

    for (const pf of this.particles) {
      const pos = pf.positions;
      const count = pos.length / 3;
      const bounds = pf.bounds;
      for (let i = 0; i < count; i++) {
        const s = pf.speeds[i];
        if (pf.kind === 'embers') {
          pos[i * 3 + 1] += dt * s * 0.85;
          pos[i * 3] += Math.sin(t * 0.7 + i) * dt * 0.12;
          if (pos[i * 3 + 1] > 10.5) {
            pos[i * 3 + 1] = 0.1;
            pos[i * 3] = bounds.minX + Math.random() * (bounds.maxX - bounds.minX);
            pos[i * 3 + 2] = bounds.minZ + Math.random() * (bounds.maxZ - bounds.minZ);
          }
        } else if (pf.kind === 'snow') {
          pos[i * 3 + 1] -= dt * s * 0.5;
          pos[i * 3] += Math.sin(t * 0.5 + i * 0.7) * dt * 0.18;
          if (pos[i * 3 + 1] < 0.05) {
            pos[i * 3 + 1] = 9.4;
            pos[i * 3] = bounds.minX + Math.random() * (bounds.maxX - bounds.minX);
            pos[i * 3 + 2] = bounds.minZ + Math.random() * (bounds.maxZ - bounds.minZ);
          }
        } else {
          pos[i * 3] += Math.sin(t * 0.21 + i * 1.4) * dt * 0.25;
          pos[i * 3 + 1] += Math.cos(t * 0.17 + i) * dt * 0.08;
          pos[i * 3 + 2] += Math.cos(t * 0.19 + i * 0.6) * dt * 0.25;
        }
      }
      (pf.points.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    }

    if (this.coreGlow) {
      this.coreGlow.material.opacity = 0.34 + Math.sin(t * 1.3) * 0.1;
    }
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
    this.materials.dispose();
    this.glow.dispose();
    this.root.clear();
  }
}
