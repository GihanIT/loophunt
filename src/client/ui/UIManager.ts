import type { SettingsStore } from '../core/Settings';
import { HUD, type HudCallbacks } from './HUD';
import { MenuUI, type MenuCallbacks } from './MenuUI';

/** Owns the persistent UI layers so game and menu code stay decoupled. */
export class UIManager {
  readonly menuLayer: HTMLDivElement;
  readonly hudLayer: HTMLDivElement;
  readonly menu: MenuUI;
  readonly hud: HUD;

  constructor(
    root: HTMLElement,
    settings: SettingsStore,
    menuCallbacks: MenuCallbacks,
    hudCallbacks: HudCallbacks,
  ) {
    this.menuLayer = document.createElement('div');
    this.menuLayer.className = 'menu-layer';
    this.hudLayer = document.createElement('div');
    this.hudLayer.className = 'hud-layer';
    root.append(this.menuLayer, this.hudLayer);
    this.menu = new MenuUI(this.menuLayer, settings, menuCallbacks);
    this.hud = new HUD(this.hudLayer, hudCallbacks);
    this.hud.hide();
  }
}
