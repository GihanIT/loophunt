import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { GameSettings, Quality } from './Settings';
import {
  checkRenderBudget,
  estimateSceneTextureMemory,
  RENDER_BUDGETS,
  type RenderBudget,
  type RenderBudgetViolation,
} from './RenderBudget';

export interface QualityProfile {
  bloom: boolean;
  bloomStrength: number;
  shadows: boolean;
  shadowMapSize: number;
  pixelRatioCap: number;
  particleScale: number;
  envMap: boolean;
  maxDpr: number;
  /** Use cheap Lambert/basic materials on the Low profile. */
  cheapMaterials: boolean;
  /** 0..1 scale for optional prop/set dressing details. */
  detailScale: number;
  /** Split map geometry into room groups for portal/frustum culling. */
  roomCulling: boolean;
  /** Lowest adaptive render scale permitted by the profile. */
  minAdaptive: number;
  /** Starting adaptive scale for a profile; Low reserves a small 60 FPS margin. */
  initialAdaptive: number;
  /** Highest adaptive scale the profile may raise itself to. */
  maxAdaptive: number;
  budget: RenderBudget;
}

export interface FrameStats {
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  /** FPS derived from the slowest 1% of recorded frame times. */
  low1Fps: number;
  avgFps: number;
  samples: number;
}

export interface RenderStats {
  fps: number;
  frame: FrameStats;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  /** Estimated scene texture bytes; approximate for compressed formats. */
  textureBytes: number;
  programs: number;
  pixelRatio: number;
  resolution: number;
  quality: Quality;
  budget: RenderBudget;
  violations: RenderBudgetViolation[];
}

export const QUALITY_PROFILES: Record<Quality, QualityProfile> = {
  low: {
    bloom: false,
    bloomStrength: 0,
    shadows: false,
    shadowMapSize: 0,
    pixelRatioCap: 1,
    particleScale: 0.25,
    envMap: false,
    maxDpr: 1,
    cheapMaterials: true,
    detailScale: 0.55,
    roomCulling: false,
    minAdaptive: 0.75,
    initialAdaptive: 0.75,
    maxAdaptive: 0.9,
    budget: RENDER_BUDGETS.low,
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
    cheapMaterials: false,
    detailScale: 0.8,
    roomCulling: true,
    minAdaptive: 0.65,
    initialAdaptive: 1,
    maxAdaptive: 1,
    budget: RENDER_BUDGETS.medium,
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
    cheapMaterials: false,
    detailScale: 1,
    roomCulling: true,
    minAdaptive: 0.6,
    initialAdaptive: 1,
    maxAdaptive: 1,
    budget: RENDER_BUDGETS.high,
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
  private readonly frameTimes = new Float32Array(600);
  private frameTimeCount = 0;
  private frameTimeIndex = 0;
  fps = 60;

  constructor(canvas: HTMLCanvasElement, settings: GameSettings) {
    this.canvas = canvas;
    this.quality = settings.quality;
    this.profile = QUALITY_PROFILES[settings.quality];
    this.adaptive = this.profile.initialAdaptive;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      // Low starts without MSAA; this is a meaningful integrated-GPU saving.
      antialias: settings.quality !== 'low',
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.setClearColor(0x03060b, 1);
    // Accumulate world + weapon-overlay + post passes for one frame, then
    // inspect totals through getStats().
    this.renderer.info.autoReset = false;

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
    this.adaptive = this.profile.initialAdaptive;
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
    // Frame-time ring buffer for p50/p95/p99 and 1% low reporting.
    const frameMs = dt * 1000;
    if (Number.isFinite(frameMs) && frameMs >= 0) {
      this.frameTimes[this.frameTimeIndex] = frameMs;
      this.frameTimeIndex = (this.frameTimeIndex + 1) % this.frameTimes.length;
      this.frameTimeCount = Math.min(this.frameTimeCount + 1, this.frameTimes.length);
    }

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
    if (this.scaleTimer >= 2.5) {
      this.scaleTimer = 0;
      if (this.autoScale) {
        // Keep headroom for the 60 FPS target instead of waiting for a 48 FPS
        // floor. The Low profile has a 0.75 minimum render scale.
        if (this.fps < 55 && this.adaptive > this.profile.minAdaptive) {
          this.adaptive = Math.max(this.profile.minAdaptive, this.adaptive - 0.08);
          this.applyPixelRatio();
          if (this.composer) {
            this.composer.setPixelRatio(this.effectiveRatio());
            this.composer.setSize(window.innerWidth, window.innerHeight);
          }
        } else if (this.fps > 62 && this.adaptive < this.profile.maxAdaptive) {
          this.adaptive = Math.min(this.profile.maxAdaptive, this.adaptive + 0.04);
          this.applyPixelRatio();
          if (this.composer) {
            this.composer.setPixelRatio(this.effectiveRatio());
            this.composer.setSize(window.innerWidth, window.innerHeight);
          }
        }
      }
    }
  }

  getFrameStats(): FrameStats {
    const count = this.frameTimeCount;
    if (count === 0) {
      return { p50Ms: 0, p95Ms: 0, p99Ms: 0, low1Fps: 0, avgFps: 0, samples: 0 };
    }
    const sorted = Array.from(this.frameTimes.slice(0, count)).sort((a, b) => a - b);
    const at = (percentile: number): number =>
      sorted[Math.min(count - 1, Math.max(0, Math.floor((count - 1) * percentile)))];
    const slowCount = Math.max(1, Math.ceil(count * 0.01));
    let slowTotal = 0;
    for (let i = count - slowCount; i < count; i++) slowTotal += sorted[i];
    const avgMs = sorted.reduce((sum, value) => sum + value, 0) / count;
    return {
      p50Ms: at(0.5),
      p95Ms: at(0.95),
      p99Ms: at(0.99),
      low1Fps: slowTotal > 0 ? 1000 / (slowTotal / slowCount) : 0,
      avgFps: avgMs > 0 ? 1000 / avgMs : 0,
      samples: count,
    };
  }

  resetFrameStats(): void {
    this.frameTimeCount = 0;
    this.frameTimeIndex = 0;
  }

  /**
   * Current render statistics and budget check. Pass the active world scene to
   * include an estimated texture-memory reading.
   */
  getStats(scene?: THREE.Object3D): RenderStats {
    const info = this.renderer.info;
    const textureEstimate = scene
      ? estimateSceneTextureMemory(scene)
      : { textureCount: 0, bytes: 0 };
    const budget = this.profile.budget;
    const stats = {
      calls: info.render.calls,
      triangles: info.render.triangles,
      textures: info.memory.textures,
      textureBytes: textureEstimate.bytes,
      geometries: info.memory.geometries,
    };
    return {
      fps: Math.round(this.fps),
      frame: this.getFrameStats(),
      ...stats,
      programs: info.programs?.length ?? 0,
      pixelRatio: this.renderer.getPixelRatio(),
      resolution: this.resolutionNow,
      quality: this.quality,
      budget,
      violations: checkRenderBudget(stats, budget),
    };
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
    this.renderer.info.reset();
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
