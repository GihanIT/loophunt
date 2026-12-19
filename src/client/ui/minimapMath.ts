import { MOVE } from '@shared/constants';
import type { MapDefinition, MinimapLevel } from '@shared/maps/types';

export type MinimapColorMode = 'default' | 'contrast' | 'colorblind';
export type MinimapSize = 'small' | 'medium' | 'large';

export interface MinimapOptions {
  size: MinimapSize;
  visible: boolean;
  colors: MinimapColorMode;
}

export const MINIMAP_DEFAULT_OPTIONS: MinimapOptions = {
  size: 'medium',
  visible: true,
  colors: 'default',
};

/** Colour tokens shared by the canvas renderer and the tactical-map legend. */
export interface MinimapPalette {
  anchor: string;
  beacon: string;
  jumpPad: string;
  echo: string;
  link: string;
  ally: string;
  plate: string;
  text: string;
}

/**
 * Accessibility palettes. `contrast` maximises luminance separation against
 * the dark plate; `colorblind` keeps every marker in the blue/amber/white band
 * so red-green deficiencies never collapse two markers into one hue.
 */
export function minimapPalette(mode: MinimapColorMode, accent: string): MinimapPalette {
  if (mode === 'contrast') {
    return {
      anchor: '#ffe14d',
      beacon: '#ff8ae2',
      jumpPad: '#5fd8ff',
      echo: '#ffffff',
      link: '#c9a6ff',
      ally: '#8fe8ff',
      plate: 'rgba(0, 0, 0, 0.94)',
      text: 'rgba(255, 255, 255, 0.9)',
    };
  }
  if (mode === 'colorblind') {
    return {
      anchor: '#ffb000',
      beacon: '#ffe066',
      jumpPad: '#3fa9ff',
      echo: '#ffffff',
      link: '#00d6a3',
      ally: '#7ec8ff',
      plate: 'rgba(2, 8, 12, 0.92)',
      text: 'rgba(236, 248, 255, 0.78)',
    };
  }
  return {
    anchor: accent,
    beacon: '#ffd166',
    jumpPad: '#7fe9ff',
    echo: '#f2feff',
    link: '#b7a5ff',
    ally: '#7fd4ff',
    plate: 'rgba(6, 12, 17, 0.88)',
    text: 'rgba(220, 238, 248, 0.62)',
  };
}

export type FloorLinkKind = 'stairs' | 'jumpPad' | 'portal';

/** A vertical traversal point rendered on both connected minimap levels. */
export interface MinimapFloorLink {
  x: number;
  z: number;
  from: number;
  to: number;
  kind: FloorLinkKind;
}

/** Index of the minimap level containing `y`, or the nearest level. */
export function levelIndexForY(levels: readonly MinimapLevel[], y: number): number {
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let index = 0; index < levels.length; index++) {
    const level = levels[index];
    if (y >= level.minY && y <= level.maxY) return index;
    const dist = y < level.minY ? level.minY - y : y - level.maxY;
    if (dist < bestDist) {
      best = index;
      bestDist = dist;
    }
  }
  return best;
}

/** Wrap a floor selection into the valid level range. */
export function cycleFloorIndex(index: number, delta: number, count: number): number {
  if (count <= 0) return 0;
  return ((index + delta) % count + count) % count;
}

const STAIR_STYLE = 'grating';

function near(a: number, b: number, tolerance: number): boolean {
  return Math.abs(a - b) <= tolerance;
}

function findLink(links: MinimapFloorLink[], link: Omit<MinimapFloorLink, 'kind'>, kind: FloorLinkKind): boolean {
  const existing = links.find(
    (candidate) =>
      candidate.from === link.from &&
      candidate.to === link.to &&
      near(candidate.x, link.x, 5) &&
      near(candidate.z, link.z, 5),
  );
  if (!existing) return false;
  // Authored-layout stairwells win over the doorway/jump-pad approximation.
  if (existing.kind !== 'stairs' && kind === 'stairs') existing.kind = 'stairs';
  return true;
}

/**
 * Derive stairwell, jump-pad and cross-floor doorway links from map geometry and
 * authored room floors. Stairs are detected from the shared `MapDraft.stairs`
 * output (narrow `grating` blocks climbing between two level bands), so every
 * map gets links without hand-authored minimap link data.
 */
export function buildFloorLinks(map: MapDefinition, levels: readonly MinimapLevel[]): MinimapFloorLink[] {
  if (levels.length < 2) return [];
  const links: MinimapFloorLink[] = [];
  const rooms = new Map((map.rooms ?? []).map((room) => [room.id, room]));

  interface StairCluster {
    room?: string;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    baseY: number;
    topY: number;
    count: number;
  }
  const clusters: StairCluster[] = [];
  for (const block of map.blocks) {
    if (block.style !== STAIR_STYLE || !block.solid) continue;
    const short = Math.min(block.w, block.d);
    const long = Math.max(block.w, block.d);
    if (short > 1.3 || long > 12 || block.h > 7) continue;
    const baseY = block.y - block.h / 2;
    const topY = block.y + block.h / 2;
    // Steps of one flight are contiguous (0.9 m apart), so grow the cluster
    // bounds rather than chasing a moving centroid.
    const cluster = clusters.find(
      (candidate) =>
        candidate.room === block.room &&
        block.x >= candidate.minX - 1.5 &&
        block.x <= candidate.maxX + 1.5 &&
        block.z >= candidate.minZ - 1.5 &&
        block.z <= candidate.maxZ + 1.5,
    );
    if (!cluster) {
      clusters.push({
        room: block.room,
        minX: block.x,
        maxX: block.x,
        minZ: block.z,
        maxZ: block.z,
        baseY,
        topY,
        count: 1,
      });
    } else {
      cluster.minX = Math.min(cluster.minX, block.x);
      cluster.maxX = Math.max(cluster.maxX, block.x);
      cluster.minZ = Math.min(cluster.minZ, block.z);
      cluster.maxZ = Math.max(cluster.maxZ, block.z);
      cluster.baseY = Math.min(cluster.baseY, baseY);
      cluster.topY = Math.max(cluster.topY, topY);
      cluster.count++;
    }
  }
  for (const cluster of clusters) {
    if (cluster.count < 3) continue;
    const from = levelIndexForY(levels, cluster.baseY + 0.05);
    const to = levelIndexForY(levels, cluster.topY - 0.05);
    if (from === to) continue;
    const x = (cluster.minX + cluster.maxX) / 2;
    const z = (cluster.minZ + cluster.maxZ) / 2;
    if (findLink(links, { x, z, from, to }, 'stairs')) continue;
    links.push({ x, z, from, to, kind: 'stairs' });
  }

  for (const pad of map.jumpPads) {
    const from = levelIndexForY(levels, pad.y + 0.05);
    const apex = (pad.vy * pad.vy) / (2 * MOVE.gravity);
    let to = -1;
    let closest = Number.POSITIVE_INFINITY;
    levels.forEach((level, index) => {
      const rise = level.minY - pad.y;
      if (rise > 0.5 && rise <= apex + 0.8 && rise < closest) {
        closest = rise;
        to = index;
      }
    });
    if (to < 0 || to === from) continue;
    if (findLink(links, { x: pad.x, z: pad.z, from, to }, 'jumpPad')) continue;
    links.push({ x: pad.x, z: pad.z, from, to, kind: 'jumpPad' });
  }

  for (const portal of map.portals ?? []) {
    const a = rooms.get(portal.a);
    const b = rooms.get(portal.b);
    if (!a || !b) continue;
    const from = levelIndexForY(levels, a.floor + 0.05);
    const to = levelIndexForY(levels, b.floor + 0.05);
    if (from === to) continue;
    const [low, high] = from < to ? [from, to] : [to, from];
    if (findLink(links, { x: portal.x, z: portal.z, from: low, to: high }, 'portal')) continue;
    links.push({ x: portal.x, z: portal.z, from: low, to: high, kind: 'portal' });
  }

  return links;
}
