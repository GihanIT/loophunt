import {
  wallAlongX,
  wallAlongZ,
  type BlockStyle,
  type Gap,
  type MapBlock,
  type MinimapLevel,
  type MinimapShape,
} from './types';

/** Yaw (radians) that faces a world position from (x,z). */
export function yawToward(x: number, z: number, tx: number, tz: number): number {
  return Math.atan2(-(tx - x), -(tz - z));
}

/**
 * Authoring helper shared by the Stage 2 map set. Collects room-tagged blocks
 * with short helpers so each map file stays readable and consistent.
 */
export class MapDraft {
  readonly blocks: MapBlock[] = [];

  add(
    room: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    style: BlockStyle = 'metal',
    solid = true,
  ): MapBlock {
    const block: MapBlock = { x, y, z, w, h, d, style, solid, room };
    this.blocks.push(block);
    return block;
  }

  deco(
    room: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    style: BlockStyle = 'trim',
    yaw = 0,
  ): MapBlock {
    const block = this.add(room, x, y, z, w, h, d, style, false);
    block.yaw = yaw;
    return block;
  }

  /** Floor slab with its walkable top at `top`. */
  floor(room: string, x: number, z: number, w: number, d: number, top = 0, style: BlockStyle = 'floor'): void {
    this.add(room, x, top - 0.5, z, w, 1, d, style);
  }

  /** Catwalk / gantry slab with its walkable top at `top`. */
  catwalk(room: string, x: number, z: number, w: number, d: number, top = 4.2): void {
    this.add(room, x, top - 0.2, z, w, 0.4, d, 'grating');
  }

  wallZ(
    room: string,
    x: number,
    z0: number,
    z1: number,
    gaps: Gap[],
    height = 12,
    baseY = 0,
    thickness = 1,
    style: BlockStyle = 'wall',
  ): void {
    for (const block of wallAlongZ(x, z0, z1, gaps, height, thickness, baseY, style)) {
      block.room = room;
      this.blocks.push(block);
    }
  }

  wallX(
    room: string,
    z: number,
    x0: number,
    x1: number,
    gaps: Gap[],
    height = 12,
    baseY = 0,
    thickness = 1,
    style: BlockStyle = 'wall',
  ): void {
    for (const block of wallAlongX(z, x0, x1, gaps, height, thickness, baseY, style)) {
      block.room = room;
      this.blocks.push(block);
    }
  }

  /**
   * Stairs climbing from `baseY` to `topY`. `dir` steps toward +1/-1 on the
   * chosen axis; step rise stays below the 0.55 m step-up limit for <=10 steps.
   */
  stairs(
    room: string,
    x: number,
    z: number,
    dir: 1 | -1,
    axis: 'x' | 'z',
    width: number,
    baseY: number,
    topY: number,
    steps: number,
    style: BlockStyle = 'grating',
  ): void {
    const stepH = (topY - baseY) / steps;
    const depth = 0.9;
    for (let i = 0; i < steps; i++) {
      const top = baseY + stepH * (i + 1);
      const offset = dir * (i + 0.5) * depth;
      const px = axis === 'x' ? x + offset : x;
      const pz = axis === 'z' ? z + offset : z;
      const w = axis === 'x' ? depth + 0.02 : width;
      const d = axis === 'z' ? depth + 0.02 : width;
      this.add(room, px, (baseY + top) / 2, pz, w, top - baseY, d, style);
    }
  }
}

/** Axis-aligned minimap rectangle in XZ map space. */
export function rectShape(x0: number, z0: number, x1: number, z1: number): MinimapShape {
  return {
    kind: 'polygon',
    points: [
      [x0, z0],
      [x1, z0],
      [x1, z1],
      [x0, z1],
    ],
  };
}

/** Minimap level assembled from simple rectangles. */
export function rectLevel(
  name: string,
  minY: number,
  maxY: number,
  rects: [number, number, number, number][],
  labels: { x: number; z: number; text: string }[] = [],
): MinimapLevel {
  return { name, minY, maxY, shapes: rects.map((r) => rectShape(...r)), labels };
}
