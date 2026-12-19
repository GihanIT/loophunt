import { PLAYER_COLORS } from '@shared/constants';
import { DEFAULT_LOADOUT, WEAPONS, type WeaponId } from '@shared/config/weapons';

export type Quality = 'low' | 'medium' | 'high';
export type MinimapSizeSetting = 'small' | 'medium' | 'large';
export type MinimapColorSetting = 'default' | 'contrast' | 'colorblind';

export interface GameSettings {
  name: string;
  color: string;
  loadout: WeaponId;
  sensitivity: number;
  invertY: boolean;
  fov: number;
  quality: Quality;
  resolutionScale: number;
  autoScale: boolean;
  showFps: boolean;
  minimapSize: MinimapSizeSetting;
  minimapVisible: boolean;
  minimapColors: MinimapColorSetting;
  volMaster: number;
  volWeapons: number;
  volMusic: number;
  volAmbient: number;
  volUi: number;
}

const STORAGE_KEY = 'loophunt.settings.v2';

function randomPilot(): string {
  const n = Math.floor(1000 + Math.random() * 9000);
  return `PILOT-${n}`;
}

function detectQuality(): Quality {
  try {
    const cores = navigator.hardwareConcurrency ?? 4;
    const mem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
    if (cores <= 4 || mem <= 4) return 'low';
    if (cores >= 12) return 'high';
    return 'medium';
  } catch {
    return 'medium';
  }
}

function defaults(): GameSettings {
  return {
    name: randomPilot(),
    color: PLAYER_COLORS[0],
    loadout: DEFAULT_LOADOUT,
    sensitivity: 2.2,
    invertY: false,
    fov: 90,
    quality: detectQuality(),
    resolutionScale: 1,
    autoScale: true,
    showFps: false,
    minimapSize: 'medium',
    minimapVisible: true,
    minimapColors: 'default',
    volMaster: 0.85,
    volWeapons: 0.8,
    volMusic: 0.3,
    volAmbient: 0.5,
    volUi: 0.6,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class SettingsStore {
  value: GameSettings;
  private listeners = new Set<(s: GameSettings) => void>();

  constructor() {
    this.value = this.load();
  }

  private load(): GameSettings {
    const base = defaults();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      const merged = { ...base, ...parsed };
      merged.name = typeof merged.name === 'string' && merged.name.trim() ? merged.name.slice(0, 16) : base.name;
      if (!(PLAYER_COLORS as readonly string[]).includes(merged.color)) merged.color = base.color;
      if (!(merged.loadout in WEAPONS)) merged.loadout = base.loadout;
      merged.sensitivity = clamp(Number(merged.sensitivity) || base.sensitivity, 0.2, 8);
      merged.fov = clamp(Number(merged.fov) || base.fov, 70, 110);
      merged.resolutionScale = clamp(Number(merged.resolutionScale) || 1, 0.5, 1);
      merged.quality = ['low', 'medium', 'high'].includes(merged.quality) ? merged.quality : base.quality;
      merged.minimapSize = ['small', 'medium', 'large'].includes(merged.minimapSize)
        ? merged.minimapSize
        : base.minimapSize;
      merged.minimapVisible = typeof merged.minimapVisible === 'boolean' ? merged.minimapVisible : base.minimapVisible;
      merged.minimapColors = ['default', 'contrast', 'colorblind'].includes(merged.minimapColors)
        ? merged.minimapColors
        : base.minimapColors;
      for (const key of ['volMaster', 'volWeapons', 'volMusic', 'volAmbient', 'volUi'] as const) {
        merged[key] = clamp(Number(merged[key] ?? base[key]), 0, 1);
      }
      return merged;
    } catch {
      return base;
    }
  }

  update(patch: Partial<GameSettings>): void {
    this.value = { ...this.value, ...patch };
    this.save();
    for (const l of this.listeners) l(this.value);
  }

  set<K extends keyof GameSettings>(key: K, value: GameSettings[K]): void {
    this.update({ [key]: value } as Partial<GameSettings>);
  }

  save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.value));
    } catch {
      /* storage unavailable */
    }
  }

  subscribe(fn: (s: GameSettings) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Pointer-lock sensitivity in radians per pixel. */
  get lookSensitivity(): number {
    return this.value.sensitivity * 0.001;
  }

  reset(): void {
    this.value = defaults();
    this.save();
    for (const l of this.listeners) l(this.value);
  }
}
