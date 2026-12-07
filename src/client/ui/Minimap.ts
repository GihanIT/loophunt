import { ANCHOR } from '@shared/constants';
import { getMapVisual } from '@shared/maps';
import type { AnchorState } from '@shared/types';
import type { MapDefinition, MinimapData, MinimapLevel, MinimapShape } from '@shared/maps/types';

export interface MinimapView {
  serverNow: number;
  player: { x: number; y: number; z: number; yaw: number };
  anchor: AnchorState | null;
  ownerEcho: { x: number; y: number; z: number } | null;
  color: string;
}

const SMALL_SIZE = 256;
const FULL_W = 960;
const FULL_H = 360;
const PAD = 16;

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
  private statics: HTMLCanvasElement[] = [];
  private bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
  private accent = '#ff9b45';
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private lastDraw = 0;
  private fullOpen = false;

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
  }

  setMap(map: MapDefinition): void {
    this.map = map;
    this.data = getMapVisual(map.id).minimap ?? fallbackMinimap(map);
    this.levels = this.data.levels;
    this.bounds = { ...map.bounds };
    this.accent = map.cssAccent;
    this.panel.style.setProperty('--map-accent', this.accent);
    this.bigOverlay.style.setProperty('--map-accent', this.accent);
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
    this.levelLabel.textContent = this.levels[0]?.name ?? 'LEVEL';
    this.show();
  }

  show(): void {
    this.panel.classList.remove('hidden');
  }

  hide(): void {
    this.panel.classList.add('hidden');
    this.bigOverlay.classList.add('hidden');
    this.fullOpen = false;
  }

  toggleFullMap(): void {
    if (!this.map) return;
    this.fullOpen = !this.fullOpen;
    this.bigOverlay.classList.toggle('hidden', !this.fullOpen);
    if (this.fullOpen) this.drawFull();
  }

  get isFullMapOpen(): boolean {
    return this.fullOpen;
  }

  closeFullMap(): void {
    this.fullOpen = false;
    this.bigOverlay.classList.add('hidden');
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
    const accent = this.accent;
    ctx.clearRect(0, 0, SMALL_SIZE, SMALL_SIZE);

    // Dark floor plate.
    const [x0, y0] = this.project(this.bounds.minX, this.bounds.minZ);
    const [x1, y1] = this.project(this.bounds.maxX, this.bounds.maxZ);
    ctx.fillStyle = 'rgba(6, 12, 17, 0.88)';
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
        ctx.fillStyle = `${accent}18`;
        ctx.fill();
      }
      ctx.strokeStyle = `${accent}99`;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(220, 238, 248, 0.62)';
    ctx.font = '600 9px "Segoe UI", Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    for (const label of level.labels ?? []) {
      const [lx, ly] = this.project(label.x, label.z);
      ctx.fillText(label.text, lx, ly);
    }

    // Grid ticks.
    ctx.strokeStyle = 'rgba(255,255,255,0.045)';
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

  private levelIndexForY(y: number): number {
    let best = 0;
    let bestDist = Number.POSITIVE_INFINITY;
    this.levels.forEach((level, index) => {
      if (y >= level.minY && y <= level.maxY) {
        best = index;
        bestDist = 0;
        return;
      }
      const dist = y < level.minY ? level.minY - y : y - level.maxY;
      if (dist < bestDist) {
        best = index;
        bestDist = dist;
      }
    });
    return best;
  }

  update(view: MinimapView): void {
    if (!this.map || this.data === null) return;
    const now = performance.now();
    if (now - this.lastDraw < 100) return;
    this.lastDraw = now;
    const levelIndex = this.levelIndexForY(view.player.y);
    const level = this.levels[levelIndex];
    if (level) this.levelLabel.textContent = level.name;
    this.drawSmall(view, levelIndex);
    if (this.fullOpen) this.drawFull(view);
  }

  private drawSmall(view: MinimapView, levelIndex: number): void {
    const ctx = this.smallCtx;
    ctx.clearRect(0, 0, SMALL_SIZE, SMALL_SIZE);
    const base = this.statics[levelIndex];
    if (base) ctx.drawImage(base, 0, 0);
    this.drawMarkers(ctx, view, levelIndex, SMALL_SIZE, 0, 0, 1);
    this.drawPlayer(ctx, view);
  }

  private drawMarkers(
    ctx: CanvasRenderingContext2D,
    view: MinimapView,
    levelIndex: number,
    size: number,
    ox: number,
    oy: number,
    scale: number,
  ): void {
    const anchor = view.anchor;
    if (anchor && this.levelIndexForY(anchor.y) === levelIndex) {
      const [ax, ay] = this.project(anchor.x, anchor.z);
      const x = ox + ax * scale;
      const y = oy + ay * scale;
      const r = Math.max(4, ANCHOR.radiusXZ * this.scale * scale);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = this.accent;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = '#fff4d8';
      ctx.fill();
    }

    for (const pad of this.map?.jumpPads ?? []) {
      if (this.levelIndexForY(pad.y) !== levelIndex) continue;
      const [px, py] = this.project(pad.x, pad.z);
      const x = ox + px * scale;
      const y = oy + py * scale;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.strokeStyle = '#7fe9ff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    if (view.ownerEcho && this.levelIndexForY(view.ownerEcho.y) === levelIndex) {
      const [ex, ey] = this.project(view.ownerEcho.x, view.ownerEcho.z);
      const x = ox + ex * scale;
      const y = oy + ey * scale;
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(x, y, 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }
    void size;
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, view: MinimapView, ox = 0, oy = 0, scale = 1): void {
    const [px, py] = this.project(view.player.x, view.player.z);
    const x = ox + px * scale;
    const y = oy + py * scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-view.player.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(4.8, 5);
    ctx.lineTo(0, 2.6);
    ctx.lineTo(-4.8, 5);
    ctx.closePath();
    ctx.fillStyle = view.color;
    ctx.shadowColor = view.color;
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.restore();
  }

  private drawFull(view?: MinimapView): void {
    if (this.data === null) return;
    const ctx = this.bigCtx;
    ctx.clearRect(0, 0, FULL_W, FULL_H);
    ctx.fillStyle = 'rgba(4, 9, 13, 0.9)';
    ctx.fillRect(0, 0, FULL_W, FULL_H);
    const columns = Math.max(1, this.levels.length);
    const colW = FULL_W / columns;
    this.levels.forEach((level, index) => {
      const ox = index * colW;
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.font = '600 11px "Segoe UI", Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(level.name, ox + colW / 2, 18);
      const base = this.statics[index];
      if (base) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(ox + 8, 26, colW - 16, FULL_H - 40);
        ctx.clip();
        const s = Math.min((colW - 20) / SMALL_SIZE, (FULL_H - 40) / SMALL_SIZE);
        const dx = ox + (colW - SMALL_SIZE * s) / 2;
        ctx.drawImage(base, dx, 26, SMALL_SIZE * s, SMALL_SIZE * s);
        ctx.restore();
        if (view) {
          this.drawMarkers(ctx, view, index, SMALL_SIZE, dx, 26, s);
          if (index === this.levelIndexForY(view.player.y)) {
            this.drawPlayer(ctx, view, dx, 26, s);
          }
        }
      }
      if (index > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath();
        ctx.moveTo(ox, 26);
        ctx.lineTo(ox, FULL_H - 14);
        ctx.stroke();
      }
    });
    ctx.fillStyle = 'rgba(220,238,248,0.45)';
    ctx.font = '500 10px "Segoe UI", Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('M — CLOSE TACTICAL MAP', FULL_W / 2, FULL_H - 4);
  }
}
