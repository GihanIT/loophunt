import { ANCHOR } from '@shared/constants';
import { getMapVisual } from '@shared/maps';
import type { AnchorState, BeaconState, GameMode } from '@shared/types';
import type { MapDefinition, MinimapData, MinimapLevel, MinimapShape } from '@shared/maps/types';
import {
  buildFloorLinks,
  cycleFloorIndex,
  levelIndexForY,
  minimapPalette,
  MINIMAP_DEFAULT_OPTIONS,
  type MinimapFloorLink,
  type MinimapOptions,
  type MinimapPalette,
} from './minimapMath';

/** Team-ready ally marker; V1 free-for-all never populates this list. */
export interface MinimapAlly {
  x: number;
  y: number;
  z: number;
  team?: number | null;
}

export interface MinimapView {
  serverNow: number;
  player: { x: number; y: number; z: number; yaw: number };
  anchor: AnchorState | null;
  /** Classic-mode objective beacons. Only live/owner data is ever passed. */
  beacons?: readonly BeaconState[];
  mode?: GameMode;
  ownerEcho: { x: number; y: number; z: number } | null;
  color: string;
  /** Team-ready data hook; V1 FFA leaves this null. */
  team?: number | null;
  /** Team-ready ally markers; V1 FFA leaves this empty. */
  allies?: readonly MinimapAlly[];
}

const SMALL_SIZE = 256;
const FULL_W = 960;
const FULL_H = 360;
const PAD = 16;
const MANUAL_FLOOR_MS = 6_000;

function fallbackMinimap(map: MapDefinition): MinimapData {
  const shapes: MinimapShape[] = [
    {
      kind: 'polygon',
      points: [
        [map.bounds.minX, map.bounds.minZ],
        [map.bounds.maxX, map.bounds.minZ],
        [map.bounds.maxX, map.bounds.maxZ],
        [map.bounds.minX, map.bounds.maxZ],
      ],
    },
  ];
  for (const block of map.blocks) {
    if (!block.solid) continue;
    if (block.h < 1.2) continue;
    const halfW = block.w / 2;
    const halfD = block.d / 2;
    shapes.push({
      kind: 'polygon',
      points: [
        [block.x - halfW, block.z - halfD],
        [block.x + halfW, block.z - halfD],
        [block.x + halfW, block.z + halfD],
        [block.x - halfW, block.z + halfD],
      ],
    });
  }
  return {
    levels: [
      {
        name: 'ARENA',
        minY: -100,
        maxY: 100,
        shapes,
        labels: [{ x: 0, z: 0, text: map.name }],
      },
    ],
  };
}

export class Minimap {
  private readonly panel: HTMLElement;
  private readonly smallCanvas: HTMLCanvasElement;
  private readonly smallCtx: CanvasRenderingContext2D;
  private readonly bigOverlay: HTMLElement;
  private readonly bigCanvas: HTMLCanvasElement;
  private readonly bigCtx: CanvasRenderingContext2D;
  private readonly levelLabel: HTMLElement;
  private readonly title: HTMLElement;
  private map: MapDefinition | null = null;
  private data: MinimapData | null = null;
  private levels: MinimapLevel[] = [];
  private links: MinimapFloorLink[] = [];
  private statics: HTMLCanvasElement[] = [];
  private bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
  private accent = '#ff9b45';
  private palette: MinimapPalette = minimapPalette('default', this.accent);
  private options: MinimapOptions = { ...MINIMAP_DEFAULT_OPTIONS };
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private lastDraw = 0;
  private fullOpen = false;
  private active = false;
  private selectedFloor: number | null = null;
  private manualFloorUntil = 0;
  private lastView: MinimapView | null = null;

  constructor(root: HTMLElement) {
    const panel = root.querySelector<HTMLElement>('#minimap-panel');
    const small = root.querySelector<HTMLCanvasElement>('#minimap-canvas');
    const overlay = root.querySelector<HTMLElement>('#bigmap-overlay');
    const big = root.querySelector<HTMLCanvasElement>('#bigmap-canvas');
    const level = root.querySelector<HTMLElement>('#minimap-level');
    const title = root.querySelector<HTMLElement>('#bigmap-title');
    if (!panel || !small || !overlay || !big || !level || !title) {
      throw new Error('minimap HUD elements missing');
    }
    this.panel = panel;
    this.smallCanvas = small;
    const smallCtx = small.getContext('2d');
    const bigCtx = big.getContext('2d');
    if (!smallCtx || !bigCtx) throw new Error('minimap canvas context unavailable');
    this.smallCtx = smallCtx;
    this.bigOverlay = overlay;
    this.bigCanvas = big;
    this.bigCtx = bigCtx;
    this.levelLabel = level;
    this.title = title;
    this.smallCanvas.width = SMALL_SIZE;
    this.smallCanvas.height = SMALL_SIZE;
    this.bigCanvas.width = FULL_W;
    this.bigCanvas.height = FULL_H;
    this.panel.classList.add('hidden');
    this.bigOverlay.classList.add('hidden');
    this.applyOptionStyles();
  }

  /** Apply user minimap size / visibility / accessibility colour settings. */
  setOptions(options: MinimapOptions): void {
    const paletteChanged = this.options.colors !== options.colors;
    this.options = { ...options };
    this.applyOptionStyles();
    if (paletteChanged) {
      this.palette = minimapPalette(this.options.colors, this.accent);
      this.applyOptionStyles();
      if (this.data) this.statics = this.levels.map((level) => this.renderStatic(level));
      if (this.fullOpen) this.drawFull(this.lastView ?? undefined);
    }
    this.updateVisibility();
  }

  setMap(map: MapDefinition): void {
    this.map = map;
    this.data = getMapVisual(map.id).minimap ?? fallbackMinimap(map);
    this.levels = this.data.levels;
    this.bounds = { ...map.bounds };
    this.accent = map.cssAccent;
    this.palette = minimapPalette(this.options.colors, this.accent);
    this.links = buildFloorLinks(map, this.levels);
    this.title.textContent = map.name;
    const width = this.bounds.maxX - this.bounds.minX;
    const depth = this.bounds.maxZ - this.bounds.minZ;
    this.scale = Math.min(
      (SMALL_SIZE - PAD * 2) / Math.max(1, width),
      (SMALL_SIZE - PAD * 2) / Math.max(1, depth),
    );
    this.offsetX = (SMALL_SIZE - width * this.scale) / 2;
    this.offsetY = (SMALL_SIZE - depth * this.scale) / 2;
    this.statics = this.levels.map((level) => this.renderStatic(level));
    this.selectedFloor = null;
    this.manualFloorUntil = 0;
    this.lastView = null;
    this.levelLabel.textContent = this.levels[0]?.name ?? 'LEVEL';
    this.applyOptionStyles();
    this.show();
  }

  private applyOptionStyles(): void {
    this.panel.classList.toggle('minimap-size-small', this.options.size === 'small');
    this.panel.classList.toggle('minimap-size-large', this.options.size === 'large');
    this.panel.style.setProperty('--map-accent', this.palette.anchor);
    this.bigOverlay.style.setProperty('--map-accent', this.palette.anchor);
    this.bigOverlay.style.setProperty('--mm-objective', this.palette.beacon);
    this.bigOverlay.style.setProperty('--mm-anchor', this.palette.anchor);
    this.bigOverlay.style.setProperty('--mm-pad', this.palette.jumpPad);
    this.bigOverlay.style.setProperty('--mm-echo', this.palette.echo);
    this.bigOverlay.style.setProperty('--mm-link', this.palette.link);
    this.bigOverlay.style.setProperty('--mm-self', '#ffffff');
    this.panel.style.setProperty('--mm-link', this.palette.link);
    this.panel.style.setProperty('--mm-pad', this.palette.jumpPad);
  }

  show(): void {
    this.active = true;
    this.updateVisibility();
  }

  hide(): void {
    this.active = false;
    this.bigOverlay.classList.add('hidden');
    this.fullOpen = false;
    this.selectedFloor = null;
    this.manualFloorUntil = 0;
    this.updateVisibility();
  }

  private updateVisibility(): void {
    const showPanel = this.active && this.options.visible && this.map !== null;
    this.panel.classList.toggle('hidden', !showPanel);
  }

  toggleFullMap(): void {
    if (!this.map) return;
    this.fullOpen = !this.fullOpen;
    this.bigOverlay.classList.toggle('hidden', !this.fullOpen);
    if (this.fullOpen) this.drawFull(this.lastView ?? undefined);
  }

  get isFullMapOpen(): boolean {
    return this.fullOpen;
  }

  closeFullMap(): void {
    this.fullOpen = false;
    this.bigOverlay.classList.add('hidden');
  }

  /** PageUp/PageDown floor browsing; auto-follow resumes after 6 s. */
  cycleFloor(delta: number): void {
    if (!this.map || this.levels.length < 2) return;
    const base = this.selectedFloor ?? levelIndexForY(this.levels, this.lastView?.player.y ?? this.levels[0].minY);
    this.selectedFloor = cycleFloorIndex(base, delta, this.levels.length);
    this.manualFloorUntil = performance.now() + MANUAL_FLOOR_MS;
    this.lastDraw = 0;
    if (this.lastView) this.update(this.lastView);
  }

  private project(x: number, z: number): [number, number] {
    return [this.offsetX + (x - this.bounds.minX) * this.scale, this.offsetY + (z - this.bounds.minZ) * this.scale];
  }

  private renderStatic(level: MinimapLevel): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = SMALL_SIZE;
    canvas.height = SMALL_SIZE;
    const ctx = canvas.getContext('2d');
    if (!ctx) return canvas;
    const palette = this.palette;
    ctx.clearRect(0, 0, SMALL_SIZE, SMALL_SIZE);

    // Dark floor plate.
    const [x0, y0] = this.project(this.bounds.minX, this.bounds.minZ);
    const [x1, y1] = this.project(this.bounds.maxX, this.bounds.maxZ);
    ctx.fillStyle = palette.plate;
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0);

    for (const shape of level.shapes) {
      if (shape.points.length < 2) continue;
      ctx.beginPath();
      const [sx, sy] = this.project(shape.points[0][0], shape.points[0][1]);
      ctx.moveTo(sx, sy);
      for (let i = 1; i < shape.points.length; i++) {
        const [px, py] = this.project(shape.points[i][0], shape.points[i][1]);
        ctx.lineTo(px, py);
      }
      if (shape.kind === 'polygon') {
        ctx.closePath();
        ctx.fillStyle = `${this.accent}18`;
        ctx.fill();
      }
      ctx.strokeStyle = `${this.accent}99`;
      ctx.lineWidth = this.options.colors === 'contrast' ? 2 : 1.4;
      ctx.stroke();
    }

    ctx.fillStyle = palette.text;
    ctx.font = '600 9px "Segoe UI", Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const label of level.labels ?? []) {
      const [lx, ly] = this.project(label.x, label.z);
      ctx.fillText(label.text, lx, ly);
    }

    // Grid ticks.
    ctx.strokeStyle = this.options.colors === 'contrast' ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.045)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const t = i / 4;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + (y1 - y0) * t);
      ctx.lineTo(x1, y0 + (y1 - y0) * t);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x0 + (x1 - x0) * t, y0);
      ctx.lineTo(x0 + (x1 - x0) * t, y1);
      ctx.stroke();
    }
    return canvas;
  }

  private manualFloorActive(now: number): boolean {
    if (this.selectedFloor !== null && now >= this.manualFloorUntil) {
      this.selectedFloor = null;
      this.manualFloorUntil = 0;
    }
    return this.selectedFloor !== null;
  }

  update(view: MinimapView): void {
    if (!this.map || this.data === null) return;
    this.lastView = view;
    const now = performance.now();
    if (now - this.lastDraw < 100) return;
    this.lastDraw = now;
    const playerLevel = levelIndexForY(this.levels, view.player.y);
    const manual = this.manualFloorActive(now);
    const levelIndex = manual ? (this.selectedFloor ?? playerLevel) : playerLevel;
    const level = this.levels[levelIndex];
    if (level) {
      let suffix = '';
      if (manual) suffix = levelIndex === playerLevel ? ' · MANUAL' : playerLevel > levelIndex ? ' · ▲' : ' · ▼';
      this.levelLabel.textContent = `${level.name}${suffix}`;
    }
    this.drawSmall(view, levelIndex);
    if (this.fullOpen) this.drawFull(view);
  }

  private drawSmall(view: MinimapView, levelIndex: number): void {
    const ctx = this.smallCtx;
    ctx.clearRect(0, 0, SMALL_SIZE, SMALL_SIZE);
    const base = this.statics[levelIndex];
    if (base) ctx.drawImage(base, 0, 0);
    this.drawFloorLinks(ctx, levelIndex, levelIndexForY(this.levels, view.player.y));
    this.drawMarkers(ctx, view, levelIndex, 0, 0, 1);
    if (levelIndexForY(this.levels, view.player.y) === levelIndex) {
      this.drawPlayer(ctx, view);
    }
  }

  /** Link glyphs show how the displayed floor connects to the others. */
  private drawFloorLinks(
    ctx: CanvasRenderingContext2D,
    levelIndex: number,
    playerLevel: number,
  ): void {
    const now = performance.now();
    for (const link of this.links) {
      if (link.from !== levelIndex && link.to !== levelIndex) continue;
      const [lx, ly] = this.project(link.x, link.z);
      const other = link.from === levelIndex ? link.to : link.from;
      const dir = other > levelIndex ? -1 : 1;
      this.drawLinkGlyph(ctx, lx, ly, link.kind, dir, now);
      if (playerLevel === levelIndex && link.kind === 'stairs') {
        // Subtle halo so stairwells read at a glance on the small map.
        ctx.beginPath();
        ctx.arc(lx, ly, 7, 0, Math.PI * 2);
        ctx.strokeStyle = `${this.palette.link}33`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  private drawLinkGlyph(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    kind: MinimapFloorLink['kind'],
    dir: -1 | 1,
    now: number,
  ): void {
    const color = this.palette.link;
    const strong = this.options.colors === 'contrast';
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = strong ? 2 : 1.4;
    ctx.lineCap = 'round';
    if (kind === 'stairs') {
      ctx.beginPath();
      ctx.moveTo(x - 2.5, y - 4);
      ctx.lineTo(x - 2.5, y + 4);
      ctx.moveTo(x + 2.5, y - 4);
      ctx.lineTo(x + 2.5, y + 4);
      for (let r = -2; r <= 2; r += 2) {
        ctx.moveTo(x - 2.5, y + r);
        ctx.lineTo(x + 2.5, y + r);
      }
      ctx.stroke();
    } else if (kind === 'jumpPad') {
      ctx.beginPath();
      ctx.moveTo(x, y - 5);
      ctx.lineTo(x + 4, y + 1);
      ctx.lineTo(x + 1.6, y + 1);
      ctx.lineTo(x + 1.6, y + 5);
      ctx.lineTo(x - 1.6, y + 5);
      ctx.lineTo(x - 1.6, y + 1);
      ctx.lineTo(x - 4, y + 1);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, 3.4, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (kind !== 'jumpPad') {
      const bob = Math.sin(now / 300) * 1.2;
      ctx.beginPath();
      ctx.moveTo(x - 2.2, y + dir * (6 + bob));
      ctx.lineTo(x, y + dir * (3.6 + bob));
      ctx.lineTo(x + 2.2, y + dir * (6 + bob));
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawMarkers(
    ctx: CanvasRenderingContext2D,
    view: MinimapView,
    levelIndex: number,
    ox: number,
    oy: number,
    scale: number,
  ): void {
    const palette = this.palette;
    const objective = view.mode === 'classic' ? (view.beacons ?? []).filter((beacon) => beacon.active) : [];
    if (view.mode === 'classic') {
      for (const beacon of objective) {
        if (levelIndexForY(this.levels, beacon.y) !== levelIndex) continue;
        const [bx, by] = this.project(beacon.x, beacon.z);
        const x = ox + bx * scale;
        const y = oy + by * scale;
        ctx.beginPath();
        ctx.moveTo(x, y - 5.5);
        ctx.lineTo(x + 5.5, y);
        ctx.lineTo(x, y + 5.5);
        ctx.lineTo(x - 5.5, y);
        ctx.closePath();
        ctx.fillStyle = `${palette.beacon}33`;
        ctx.fill();
        ctx.strokeStyle = palette.beacon;
        ctx.lineWidth = this.options.colors === 'contrast' ? 2.2 : 1.8;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = beacon.claimedByYou ? palette.echo : palette.beacon;
        ctx.fill();
      }
    } else if (view.anchor && levelIndexForY(this.levels, view.anchor.y) === levelIndex) {
      const anchor = view.anchor;
      const [ax, ay] = this.project(anchor.x, anchor.z);
      const x = ox + ax * scale;
      const y = oy + ay * scale;
      const r = Math.max(4, ANCHOR.radiusXZ * this.scale * scale);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = palette.anchor;
      ctx.lineWidth = anchor.contested ? 2.6 : 2;
      ctx.stroke();
      if (anchor.contested) {
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.arc(x, y, r + 3, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = '#fff4d8';
      ctx.fill();
    }

    for (const pad of this.map?.jumpPads ?? []) {
      if (levelIndexForY(this.levels, pad.y) !== levelIndex) continue;
      const linked = this.links.some(
        (link) => link.kind === 'jumpPad' && Math.abs(link.x - pad.x) < 0.5 && Math.abs(link.z - pad.z) < 0.5,
      );
      if (linked) continue;
      const [px, py] = this.project(pad.x, pad.z);
      const x = ox + px * scale;
      const y = oy + py * scale;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.strokeStyle = palette.jumpPad;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    if (view.ownerEcho && levelIndexForY(this.levels, view.ownerEcho.y) === levelIndex) {
      const [ex, ey] = this.project(view.ownerEcho.x, view.ownerEcho.z);
      const x = ox + ex * scale;
      const y = oy + ey * scale;
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = palette.echo;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // Team-ready hook: only allied markers are ever rendered, never enemies.
    for (const ally of view.allies ?? []) {
      if (levelIndexForY(this.levels, ally.y) !== levelIndex) continue;
      const [ax, ay] = this.project(ally.x, ally.z);
      const x = ox + ax * scale;
      const y = oy + ay * scale;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = palette.ally;
      ctx.fill();
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, view: MinimapView, ox = 0, oy = 0, scale = 1): void {
    const [px, py] = this.project(view.player.x, view.player.z);
    const x = ox + px * scale;
    const y = oy + py * scale;
    const fill = this.options.colors === 'contrast' ? '#ffffff' : view.color;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-view.player.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(4.8, 5);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(-4.8, 5);
    ctx.closePath();
    ctx.fillStyle = fill;
    if (this.options.colors === 'default') {
      ctx.shadowColor = fill;
      ctx.shadowBlur = 8;
    } else {
      ctx.strokeStyle = this.options.colors === 'contrast' ? '#000000' : '#001018';
      ctx.lineWidth = 1.6;
    }
    ctx.fill();
    if (this.options.colors !== 'default') ctx.stroke();
    ctx.restore();
  }

  /** Fit the tactical map inside the viewport at 720p and 1080p alike. */
  private layoutFull(): void {
    if (typeof window === 'undefined') return;
    const maxHeight = window.innerHeight - 210;
    const width = Math.max(
      420,
      Math.min(1020, window.innerWidth * 0.92 - 40, Math.max(420, maxHeight) * (FULL_W / FULL_H)),
    );
    this.bigCanvas.style.width = `${Math.round(width)}px`;
  }

  private drawFull(view?: MinimapView): void {
    if (this.data === null) return;
    this.layoutFull();
    const ctx = this.bigCtx;
    ctx.clearRect(0, 0, FULL_W, FULL_H);
    ctx.fillStyle = this.palette.plate;
    ctx.fillRect(0, 0, FULL_W, FULL_H);
    const columns = Math.max(1, this.levels.length);
    const colW = FULL_W / columns;
    const playerLevel = view ? levelIndexForY(this.levels, view.player.y) : -1;
    const selected = view
      ? (this.manualFloorActive(performance.now()) ? (this.selectedFloor ?? playerLevel) : playerLevel)
      : -1;
    const transforms: { dx: number; s: number }[] = [];

    this.levels.forEach((level, index) => {
      const ox = index * colW;
      const isSelected = index === selected;
      if (isSelected) {
        ctx.fillStyle = 'rgba(255,255,255,0.045)';
        ctx.fillRect(ox + 1, 24, colW - 2, FULL_H - 38);
      }
      ctx.fillStyle = isSelected ? '#ffffff' : this.palette.text;
      ctx.font = `${isSelected ? '700' : '600'} 11px "Segoe UI", Inter, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`${isSelected ? '▶ ' : ''}${level.name}`, ox + colW / 2, 18);
      const base = this.statics[index];
      if (base) {
        const s = Math.min((colW - 20) / SMALL_SIZE, (FULL_H - 40) / SMALL_SIZE);
        const dx = ox + (colW - SMALL_SIZE * s) / 2;
        transforms[index] = { dx, s };
        ctx.save();
        ctx.beginPath();
        ctx.rect(ox + 8, 24, colW - 16, FULL_H - 38);
        ctx.clip();
        ctx.drawImage(base, dx, 26, SMALL_SIZE * s, SMALL_SIZE * s);
        ctx.restore();
      }
      if (index > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath();
        ctx.moveTo(ox, 24);
        ctx.lineTo(ox, FULL_H - 14);
        ctx.stroke();
      }
    });

    // Vertical traversal connectors between level columns.
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = `${this.palette.link}88`;
    ctx.lineWidth = 1.2;
    for (const link of this.links) {
      const a = transforms[link.from];
      const b = transforms[link.to];
      if (!a || !b) continue;
      const [ax, ay] = this.project(link.x, link.z);
      const [bx, by] = this.project(link.x, link.z);
      ctx.beginPath();
      ctx.moveTo(a.dx + ax * a.s, 26 + ay * a.s);
      ctx.lineTo(b.dx + bx * b.s, 26 + by * b.s);
      ctx.stroke();
    }
    ctx.restore();

    if (view) {
      this.levels.forEach((_level, index) => {
        const t = transforms[index];
        if (!t) return;
        this.drawFloorLinksFull(ctx, view, index, t.dx, 26, t.s);
        this.drawMarkers(ctx, view, index, t.dx, 26, t.s);
        if (index === playerLevel) this.drawPlayer(ctx, view, t.dx, 26, t.s);
      });
    }

    ctx.fillStyle = this.palette.text;
    ctx.font = '500 10px "Segoe UI", Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('M — CLOSE TACTICAL MAP · PGUP/PGDN — FLOOR', FULL_W / 2, FULL_H - 4);
  }

  private drawFloorLinksFull(
    ctx: CanvasRenderingContext2D,
    view: MinimapView,
    levelIndex: number,
    ox: number,
    oy: number,
    scale: number,
  ): void {
    const now = performance.now();
    for (const link of this.links) {
      if (link.from !== levelIndex && link.to !== levelIndex) continue;
      const [lx, ly] = this.project(link.x, link.z);
      const other = link.from === levelIndex ? link.to : link.from;
      const dir = other > levelIndex ? -1 : 1;
      this.drawLinkGlyph(ctx, ox + lx * scale, oy + ly * scale, link.kind, dir, now);
    }
    void view;
  }
}
