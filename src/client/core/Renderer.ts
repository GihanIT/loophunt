import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { GameSettings, Quality } from './Settings';

export interface QualityProfile {
  bloom: boolean;
  bloomStrength: number;
  shadows: boolean;
  shadowMapSize: number;
  pixelRatioCap: number;
  particleScale: number;
  envMap: boolean;
  maxDpr: number;
}

export const QUALITY_PROFILES: Record<Quality, QualityProfile> = {
  low: {
    bloom: false,
    bloomStrength: 0,
    shadows: false,
    shadowMapSize: 0,
    pixelRatioCap: 1,
    particleScale: 0.35,
    envMap: false,
    maxDpr: 1,
  },
  medium: {
    bloom: true,
    bloomStrength: 0.3,
    shadows: true,
    shadowMapSize: 1024,
    pixelRatioCap: 1.25,
    particleScale: 0.7,
    envMap: true,
    maxDpr: 1.5,
  },
  high: {
    bloom: true,
    bloomStrength: 0.5,
    shadows: true,
    shadowMapSize: 2048,
    pixelRatioCap: 1.5,
    particleScale: 1,
    envMap: true,
    maxDpr: 2,
  },
};

export class Renderer {
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  readonly weaponCamera: THREE.PerspectiveCamera;
  readonly canvas: HTMLCanvasElement;
  profile: QualityProfile;
  quality: Quality;

  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private renderPass: RenderPass | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private composerQuality: Quality | null = null;
  private composerW = 0;
  private composerH = 0;

  private resolutionScale = 1;
  private autoScale = true;
  private adaptive = 1;
  private frameAccum = 0;
  private frameCount = 0;
  private scaleTimer = 0;
  fps = 60;

  constructor(canvas: HTMLCanvasElement, settings: GameSettings) {
    this.canvas = canvas;
    this.quality = settings.quality;
    this.profile = QUALITY_PROFILES[settings.quality];

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(0x03060b, 1);

    this.camera = new THREE.PerspectiveCamera(settings.fov, 1, 0.06, 400);
    this.camera.rotation.order = 'YXZ';
    this.weaponCamera = new THREE.PerspectiveCamera(55, 1, 0.01, 5);

    this.applySettings(settings);
    this.resize();
  }

  applySettings(settings: GameSettings): void {
    this.camera.fov = settings.fov;
    this.camera.updateProjectionMatrix();
    this.resolutionScale = settings.resolutionScale;
    this.autoScale = settings.autoScale;
    if (settings.quality !== this.quality) {
      this.setQuality(settings.quality);
    } else {
      this.applyPixelRatio();
    }
  }

  setQuality(q: Quality): void {
    if (q === this.quality && this.profile) return;
    this.quality = q;
    this.profile = QUALITY_PROFILES[q];
    if (this.profile.shadows) {
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    } else {
      this.renderer.shadowMap.enabled = false;
    }
    this.disposeComposer();
    this.applyPixelRatio();
  }

  get shadowsEnabled(): boolean {
    return this.profile.shadows;
  }

  /** Adds a neutral studio environment for PBR reflections where supported. */
  setupEnvironment(scene: THREE.Scene): void {
    if (!this.profile.envMap) {
      scene.environment = null;
      scene.environmentIntensity = 0;
      return;
    }
    try {
      if (!this.envRT) {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        const envScene = new RoomEnvironment();
        this.envRT = pmrem.fromScene(envScene, 0.04);
        envScene.dispose?.();
        pmrem.dispose();
      }
      scene.environment = this.envRT.texture;
      scene.environmentIntensity = 0.3;
    } catch {
      scene.environmentIntensity = 0;
    }
  }

  resize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.weaponCamera.aspect = w / h;
    this.weaponCamera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(this.effectiveRatio());
      this.composer.setSize(w, h);
      this.composerW = w;
      this.composerH = h;
    }
    this.applyPixelRatio();
  }

  private effectiveRatio(): number {
    const dpr = Math.min(window.devicePixelRatio || 1, this.profile.maxDpr);
    return Math.max(0.5, dpr * this.resolutionScale * this.adaptive);
  }

  private applyPixelRatio(): void {
    this.renderer.setPixelRatio(this.effectiveRatio());
  }

  update(dt: number): void {
    // FPS EMA + adaptive resolution.
    this.frameAccum += dt;
    this.frameCount++;
    this.scaleTimer += dt;
    if (this.frameAccum >= 0.5) {
      const inst = this.frameCount / this.frameAccum;
      this.fps = this.fps * 0.5 + inst * 0.5;
      this.frameAccum = 0;
      this.frameCount = 0;
    }
    if (this.scaleTimer >= 1.5) {
      this.scaleTimer = 0;
      if (this.autoScale) {
        if (this.fps < 48 && this.adaptive > 0.6) {
          this.adaptive = Math.max(0.6, this.adaptive - 0.08);
          this.applyPixelRatio();
          if (this.composer) {
            this.composer.setPixelRatio(this.effectiveRatio());
            this.composer.setSize(window.innerWidth, window.innerHeight);
          }
        } else if (this.fps > 58 && this.adaptive < 1) {
          this.adaptive = Math.min(1, this.adaptive + 0.04);
          this.applyPixelRatio();
          if (this.composer) {
            this.composer.setPixelRatio(this.effectiveRatio());
            this.composer.setSize(window.innerWidth, window.innerHeight);
          }
        }
      }
    }
  }

  private ensureComposer(scene: THREE.Scene, camera: THREE.Camera): void {
    if (!this.profile.bloom) {
      this.disposeComposer();
      return;
    }
    if (this.composer && this.composerQuality === this.quality) {
      if (this.renderPass) {
        this.renderPass.scene = scene;
        this.renderPass.camera = camera;
      }
      return;
    }
    this.disposeComposer();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const composer = new EffectComposer(this.renderer);
    composer.setPixelRatio(this.effectiveRatio());
    composer.setSize(w, h);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(w, h),
      this.profile.bloomStrength,
      0.5,
      1.05,
    );
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    this.composer = composer;
    this.renderPass = renderPass;
    this.bloomPass = bloom;
    this.composerQuality = this.quality;
    this.composerW = w;
    this.composerH = h;
  }

  private disposeComposer(): void {
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.composerQuality = null;
      this.bloomPass = null;
      this.renderPass = null;
    }
  }

  render(scene: THREE.Scene, camera: THREE.Camera): void {
    this.ensureComposer(scene, camera);
    if (this.composer) {
      this.composer.render();
    } else {
      this.renderer.render(scene, camera);
    }
  }

  renderWeaponOverlay(scene: THREE.Scene, camera: THREE.Camera): void {
    const prevAuto = this.renderer.autoClear;
    this.renderer.autoClear = false;
    this.renderer.clearDepth();
    this.renderer.render(scene, camera);
    this.renderer.autoClear = prevAuto;
  }

  setBloomStrength(v: number): void {
    if (this.bloomPass) this.bloomPass.strength = v;
  }

  setBloomEnabled(v: boolean): void {
    if (this.bloomPass) this.bloomPass.enabled = v;
  }

  get resolutionNow(): number {
    return this.effectiveRatio();
  }

  dispose(): void {
    this.disposeComposer();
    this.envRT?.dispose();
    this.envRT = null;
    this.renderer.dispose();
  }
}
