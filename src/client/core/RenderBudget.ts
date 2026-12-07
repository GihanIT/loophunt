import * as THREE from 'three';
import type { Quality } from './Settings';

/** Per-profile budget targets from the approved Stage 2 performance plan. */
export interface RenderBudget {
  maxDrawCalls: number;
  maxTriangles: number;
  maxTextures: number;
  /** Estimated GPU texture bytes; approximate for uncompressed images. */
  maxTextureBytes: number;
  maxGeometries: number;
}

export const RENDER_BUDGETS: Record<Quality, RenderBudget> = {
  low: {
    maxDrawCalls: 200,
    maxTriangles: 400_000,
    maxTextures: 160,
    maxTextureBytes: 64 * 1024 * 1024,
    maxGeometries: 500,
  },
  medium: {
    maxDrawCalls: 300,
    maxTriangles: 800_000,
    maxTextures: 240,
    maxTextureBytes: 128 * 1024 * 1024,
    maxGeometries: 800,
  },
  high: {
    maxDrawCalls: 500,
    maxTriangles: 1_500_000,
    maxTextures: 320,
    maxTextureBytes: 256 * 1024 * 1024,
    maxGeometries: 1200,
  },
};

export interface RenderBudgetStats {
  calls: number;
  triangles: number;
  textures: number;
  textureBytes: number;
  geometries: number;
}

export interface RenderBudgetViolation {
  metric: keyof RenderBudget;
  actual: number;
  limit: number;
}

export interface TextureMemoryEstimate {
  textureCount: number;
  bytes: number;
}

/**
 * Estimate scene texture memory from image dimensions. This intentionally
 * overestimates compressed formats (assumes 4 bytes/pixel plus mipmaps), so a
 * pass is conservative and a failure warrants inspection.
 */
export function estimateSceneTextureMemory(root: THREE.Object3D): TextureMemoryEstimate {
  const textures = new Set<THREE.Texture>();

  root.traverse((object) => {
    const holder = object as THREE.Object3D & { material?: THREE.Material | THREE.Material[] };
    if (!holder.material) return;
    const materials = Array.isArray(holder.material) ? holder.material : [holder.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value instanceof THREE.Texture) {
          textures.add(value);
        } else if (Array.isArray(value)) {
          for (const entry of value) {
            if (entry instanceof THREE.Texture) textures.add(entry);
          }
        }
      }
    }
  });

  let bytes = 0;
  for (const texture of textures) {
    const image = texture.image as
      | { width?: number; height?: number }
      | Array<{ width?: number; height?: number }>
      | null
      | undefined;
    const images = Array.isArray(image) ? image : image ? [image] : [];
    for (const entry of images) {
      const width = entry?.width ?? 0;
      const height = entry?.height ?? 0;
      if (width > 0 && height > 0) {
        // 4 bytes/pixel with a ~33% mip-chain allowance.
        bytes += width * height * 4 * 1.333;
      }
    }
  }

  return { textureCount: textures.size, bytes: Math.round(bytes) };
}

export function checkRenderBudget(stats: RenderBudgetStats, budget: RenderBudget): RenderBudgetViolation[] {
  const violations: RenderBudgetViolation[] = [];
  if (stats.calls > budget.maxDrawCalls) {
    violations.push({ metric: 'maxDrawCalls', actual: stats.calls, limit: budget.maxDrawCalls });
  }
  if (stats.triangles > budget.maxTriangles) {
    violations.push({ metric: 'maxTriangles', actual: stats.triangles, limit: budget.maxTriangles });
  }
  if (stats.textures > budget.maxTextures) {
    violations.push({ metric: 'maxTextures', actual: stats.textures, limit: budget.maxTextures });
  }
  if (stats.textureBytes > budget.maxTextureBytes) {
    violations.push({ metric: 'maxTextureBytes', actual: stats.textureBytes, limit: budget.maxTextureBytes });
  }
  if (stats.geometries > budget.maxGeometries) {
    violations.push({ metric: 'maxGeometries', actual: stats.geometries, limit: budget.maxGeometries });
  }
  return violations;
}
