import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AssetEntry } from '@shared/assets/manifest';

/**
 * Small runtime asset loader for the Stage 2 pipeline.
 *
 * M0 only wires the safe GLTF/texture loading path and cache/disposal lifecycle.
 * Draco/KTX2 decoders should be attached when the first compressed assets are
 * imported, because those decoders need browser/renderer setup.
 */
export class AssetLoader {
  readonly baseUrl: string;
  private readonly gltfLoader = new GLTFLoader();
  private readonly textureLoader = new THREE.TextureLoader();
  private readonly gltfCache = new Map<string, Promise<GLTF>>();
  private readonly textureCache = new Map<string, Promise<THREE.Texture>>();
  private readonly loadedTextures = new Set<THREE.Texture>();

  constructor(baseUrl = '/assets/') {
    this.baseUrl = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  }

  private resolve(path: string): string {
    if (
      !path ||
      path.startsWith('/') ||
      path.startsWith('\\') ||
      path.includes('\\') ||
      path.includes('..') ||
      /^[A-Za-z]:/.test(path)
    ) {
      throw new Error(`Unsafe asset path: ${path}`);
    }
    return `${this.baseUrl}${path}`;
  }

  loadGLTF(path: string): Promise<GLTF> {
    const cached = this.gltfCache.get(path);
    if (cached) return cached;
    const url = this.resolve(path);
    const promise = this.gltfLoader.loadAsync(url);
    this.gltfCache.set(path, promise);
    promise.catch(() => this.gltfCache.delete(path));
    return promise;
  }

  loadTexture(path: string, srgb = true): Promise<THREE.Texture> {
    const cached = this.textureCache.get(path);
    if (cached) return cached;
    const url = this.resolve(path);
    const promise = this.textureLoader.loadAsync(url).then((texture) => {
      texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      texture.needsUpdate = true;
      this.loadedTextures.add(texture);
      return texture;
    });
    this.textureCache.set(path, promise);
    promise.catch(() => this.textureCache.delete(path));
    return promise;
  }

  /** Load every asset entry of a kind, keyed by manifest id. */
  async preload(entries: AssetEntry[], kind: AssetEntry['kind']): Promise<Map<string, GLTF | THREE.Texture>> {
    const out = new Map<string, GLTF | THREE.Texture>();
    await Promise.all(
      entries
        .filter((entry) => entry.kind === kind)
        .map(async (entry) => {
          if (kind === 'gltf') out.set(entry.id, await this.loadGLTF(entry.path));
          else if (kind === 'texture') out.set(entry.id, await this.loadTexture(entry.path));
        }),
    );
    return out;
  }

  /** Dispose textures owned by this loader. Geometries/materials are caller-owned. */
  dispose(): void {
    for (const texture of this.loadedTextures) texture.dispose();
    this.loadedTextures.clear();
    this.gltfCache.clear();
    this.textureCache.clear();
  }
}
