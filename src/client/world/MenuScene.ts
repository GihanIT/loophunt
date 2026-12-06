import * as THREE from 'three';
import { makeGlowTexture } from './Materials';

/**
 * Animated command-deck background for the front-end screens.
 * Lightweight: a holographic pilot, loop rings, grid floor and drifting motes.
 */
export class MenuScene {
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private root = new THREE.Group();
  private ghost = new THREE.Group();
  private rings: { mesh: THREE.Mesh; speed: number; tilt: number }[] = [];
  private motes!: THREE.Points;
  private motePositions!: Float32Array;
  private moteSpeeds!: Float32Array;
  private cubes: THREE.Mesh[] = [];
  private ghostMats: THREE.ShaderMaterial[] = [];
  private glow = makeGlowTexture(128);
  private elapsed = 0;
  private disposables: { dispose: () => void }[] = [];

  constructor() {
    this.camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
    this.scene.background = new THREE.Color(0x030609);
    this.scene.fog = new THREE.Fog(0x030609, 12, 42);
    this.scene.add(this.root);
    this.buildLights();
    this.buildFloor();
    this.buildHologram();
    this.buildRings();
    this.buildMotes();
    this.buildDebris();
  }

  private track<T extends { dispose: () => void }>(o: T): T {
    this.disposables.push(o);
    return o;
  }

  private buildLights(): void {
    this.scene.add(new THREE.HemisphereLight(0x1a3a55, 0x05070a, 0.85));
    const cyan = new THREE.PointLight(0x37f0ff, 42, 18, 1.8);
    cyan.position.set(-3, 3.5, -1);
    this.scene.add(cyan);
    const magenta = new THREE.PointLight(0xff4fd8, 32, 16, 1.8);
    magenta.position.set(4, 1.5, 2);
    this.scene.add(magenta);
    const rim = new THREE.DirectionalLight(0x7a8dff, 0.6);
    rim.position.set(-2, 4, 6);
    this.scene.add(rim);
  }

  private buildFloor(): void {
    const platformMat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x121c25, metalness: 0.82, roughness: 0.32 }),
    );
    const platform = new THREE.Mesh(this.track(new THREE.CylinderGeometry(5.6, 6.2, 0.5, 64)), platformMat);
    platform.position.set(1.2, -2.25, 0);
    this.root.add(platform);

    const rimMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x37f0ff, toneMapped: false, transparent: true, opacity: 0.7 }),
    );
    const rim = new THREE.Mesh(this.track(new THREE.TorusGeometry(5.62, 0.035, 6, 96)), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(1.2, -1.99, 0);
    this.root.add(rim);

    const gridMat = this.track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { time: { value: 0 } },
        vertexShader: `varying vec2 vUv; varying vec3 vPos; void main(){ vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `
          varying vec2 vUv; varying vec3 vPos; uniform float time;
          void main(){
            vec2 p = vUv * 70.0;
            vec2 g = abs(fract(p - 0.5) - 0.5) / max(fwidth(p), vec2(0.0001));
            float line = 1.0 - min(min(g.x, g.y), 1.0);
            float radial = smoothstep(0.5, 0.05, length(vUv - 0.5));
            float scan = smoothstep(0.85, 1.0, sin((vUv.y * 90.0) - time * 2.5) * 0.5 + 0.5) * 0.3;
            vec3 col = vec3(0.12, 0.72, 0.95);
            gl_FragColor = vec4(col, (line * 0.35 + scan * line) * radial * 0.55);
          }`,
      }),
    );
    const grid = new THREE.Mesh(this.track(new THREE.PlaneGeometry(90, 90)), gridMat);
    grid.rotation.x = -Math.PI / 2;
    grid.position.y = -3.4;
    this.root.add(grid);
    this.scene.userData.gridMat = gridMat;
  }

  private buildHologram(): void {
    this.ghost.position.set(1.35, -2.0, 0);
    this.ghost.scale.setScalar(1.25);
    this.root.add(this.ghost);

    const cyan = new THREE.Color(0x46f6ff);
    const makeMat = (color: THREE.Color): THREE.ShaderMaterial => {
      const mat = this.track(
        new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uColor: { value: color }, uTime: { value: 0 }, uOpacity: { value: 1 } },
          vertexShader: `
            varying vec3 vN; varying vec3 vW; varying vec3 vV;
            void main(){
              vec4 w = modelMatrix * vec4(position,1.0);
              vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
              vV = normalize(cameraPosition - w.xyz);
              gl_Position = projectionMatrix * viewMatrix * w;
            }`,
          fragmentShader: `
            uniform vec3 uColor; uniform float uTime; uniform float uOpacity;
            varying vec3 vN; varying vec3 vW; varying vec3 vV;
            void main(){
              float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
              float scan = smoothstep(0.5, 1.0, sin(vW.y * 95.0 - uTime * 4.0) * 0.5 + 0.5);
              vec3 c = uColor * (0.5 + rim * 2.4 + scan * 0.35);
              c += vec3(0.6, 0.9, 1.0) * rim * 0.6;
              gl_FragColor = vec4(c, (0.12 + rim * 0.65 + scan * 0.08) * uOpacity);
            }`,
          toneMapped: false,
        }),
      );
      this.ghostMats.push(mat);
      return mat;
    };
    const mat = makeMat(cyan);

    const torso = new THREE.Mesh(this.track(new THREE.CapsuleGeometry(0.22, 0.46, 6, 12)), mat);
    torso.position.y = 1.08;
    this.ghost.add(torso);
    const head = new THREE.Mesh(this.track(new THREE.SphereGeometry(0.19, 18, 14)), mat);
    head.position.y = 1.66;
    this.ghost.add(head);
    const shoulders = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.62, 0.13, 0.23)), mat);
    shoulders.position.y = 1.38;
    this.ghost.add(shoulders);
    const chest = new THREE.Mesh(
      this.track(new THREE.OctahedronGeometry(0.12, 0)),
      this.track(new THREE.MeshBasicMaterial({ color: 0xe8fdff, toneMapped: false })),
    );
    chest.position.set(0, 1.15, -0.21);
    this.ghost.add(chest);

    const armL = new THREE.Mesh(this.track(new THREE.CapsuleGeometry(0.065, 0.4, 4, 8)), mat);
    armL.position.set(-0.34, 1.06, 0);
    armL.rotation.z = 0.12;
    this.ghost.add(armL);
    const armR = new THREE.Mesh(this.track(new THREE.CapsuleGeometry(0.065, 0.4, 4, 8)), mat);
    armR.position.set(0.34, 1.06, 0);
    armR.rotation.z = -0.12;
    this.ghost.add(armR);

    const legL = new THREE.Mesh(this.track(new THREE.CapsuleGeometry(0.09, 0.52, 4, 8)), mat);
    legL.position.set(-0.13, 0.42, 0);
    this.ghost.add(legL);
    const legR = new THREE.Mesh(this.track(new THREE.CapsuleGeometry(0.09, 0.52, 4, 8)), mat);
    legR.position.set(0.13, 0.42, 0);
    this.ghost.add(legR);
    this.ghost.userData.armL = armL;
    this.ghost.userData.armR = armR;
    this.ghost.userData.chest = chest;

    const glowMat = this.track(
      new THREE.SpriteMaterial({
        map: this.glow,
        color: 0x37f0ff,
        transparent: true,
        opacity: 0.35,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(4, 5, 1);
    glow.position.y = 1;
    this.ghost.add(glow);

    const beamMat = this.track(
      new THREE.MeshBasicMaterial({
        color: 0x37f0ff,
        transparent: true,
        opacity: 0.04,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    const beam = new THREE.Mesh(this.track(new THREE.CylinderGeometry(1.4, 1.9, 12, 24, 1, true)), beamMat);
    beam.position.set(1.35, 2, 0);
    this.root.add(beam);
  }

  private buildRings(): void {
    const colors = [0x37f0ff, 0xff4fd8, 0x7d8dff];
    for (let i = 0; i < 3; i++) {
      const geo = this.track(new THREE.TorusGeometry(2.4 + i * 0.55, 0.014 + i * 0.006, 6, 80));
      const mat = this.track(
        new THREE.MeshBasicMaterial({
          color: colors[i],
          transparent: true,
          opacity: 0.65 - i * 0.12,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(1.35, -0.4 + i * 0.5, 0);
      mesh.rotation.x = Math.PI / 2 + (i - 1) * 0.35;
      mesh.rotation.z = i * 0.4;
      this.root.add(mesh);
      this.rings.push({ mesh, speed: (i % 2 === 0 ? 1 : -1) * (0.12 + i * 0.05), tilt: i * 0.4 });
    }
  }

  private buildMotes(): void {
    const count = 260;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 18;
      positions[i * 3 + 1] = Math.random() * 8 - 2;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 14;
      speeds[i] = 0.1 + Math.random() * 0.35;
    }
    const geo = this.track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = this.track(
      new THREE.PointsMaterial({
        color: 0x6fd8ff,
        size: 0.035,
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.motes = new THREE.Points(geo, mat);
    this.motes.frustumCulled = false;
    this.root.add(this.motes);
    this.motePositions = positions;
    this.moteSpeeds = speeds;
  }

  private buildDebris(): void {
    const geo = this.track(new THREE.BoxGeometry(1, 1, 1));
    const mat = this.track(
      new THREE.MeshStandardMaterial({ color: 0x18242e, metalness: 0.8, roughness: 0.35 }),
    );
    const edgeMat = this.track(
      new THREE.MeshBasicMaterial({ color: 0x37f0ff, toneMapped: false, transparent: true, opacity: 0.55 }),
    );
    for (let i = 0; i < 7; i++) {
      const mesh = new THREE.Mesh(geo, mat);
      const s = 0.15 + Math.random() * 0.3;
      mesh.scale.set(s, s, s);
      mesh.position.set(
        -4 + Math.random() * 8,
        0.5 + Math.random() * 3.5,
        -3 + Math.random() * 5,
      );
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.root.add(mesh);
      this.cubes.push(mesh);
      const edge = new THREE.Mesh(geo, edgeMat);
      edge.scale.set(s * 1.04, s * 1.04, s * 1.04);
      // wireframe-ish shell
      edge.material = this.track(new THREE.MeshBasicMaterial({ color: 0x30d8ff, wireframe: true, transparent: true, opacity: 0.35, toneMapped: false }));
      mesh.add(edge);
      edge.scale.set(1.04, 1.04, 1.04);
    }
  }

  update(dt: number): void {
    this.elapsed += dt;
    const t = this.elapsed;
    for (const m of this.ghostMats) m.uniforms.uTime.value = t;
    this.ghost.position.y = -2.0 + Math.sin(t * 0.8) * 0.08;
    this.ghost.rotation.y = Math.sin(t * 0.22) * 0.35;
    const armL = this.ghost.userData.armL as THREE.Object3D;
    const armR = this.ghost.userData.armR as THREE.Object3D;
    const chest = this.ghost.userData.chest as THREE.Object3D;
    if (armL) armL.rotation.x = Math.sin(t * 0.9) * 0.08;
    if (armR) armR.rotation.x = -Math.sin(t * 0.9) * 0.08;
    if (chest) {
      chest.rotation.y = t * 1.4;
      chest.rotation.x = t * 0.7;
    }

    for (const r of this.rings) {
      r.mesh.rotation.z += r.speed * dt;
      r.mesh.rotation.y += r.speed * dt * 0.4;
    }

    for (let i = 0; i < this.cubes.length; i++) {
      const c = this.cubes[i];
      c.rotation.x += dt * 0.15 * (i % 2 ? 1 : -1);
      c.rotation.y += dt * 0.12;
      c.position.y += Math.sin(t * 0.4 + i) * dt * 0.05;
    }

    const pos = this.motePositions;
    for (let i = 0; i < this.moteSpeeds.length; i++) {
      pos[i * 3 + 1] += this.moteSpeeds[i] * dt * 0.6;
      pos[i * 3] += Math.sin(t * 0.3 + i) * dt * 0.05;
      if (pos[i * 3 + 1] > 7) {
        pos[i * 3 + 1] = -2.5;
        pos[i * 3] = (Math.random() - 0.5) * 18;
        pos[i * 3 + 2] = (Math.random() - 0.5) * 14;
      }
    }
    (this.motes.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;

    const gridMat = this.scene.userData.gridMat as THREE.ShaderMaterial | undefined;
    if (gridMat?.uniforms.time) gridMat.uniforms.time.value = t;

    const angle = Math.sin(t * 0.06) * 0.5 - 0.5;
    const radius = 7.4;
    this.camera.position.set(
      1.0 + Math.sin(angle) * radius,
      1.2 + Math.sin(t * 0.13) * 0.3,
      Math.cos(angle) * radius,
    );
    this.camera.lookAt(0.9, 0.1, 0);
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
    this.glow.dispose();
    this.scene.clear();
  }
}
