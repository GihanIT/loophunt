import * as THREE from 'three';
import { STATUS, lerpAngle } from '@shared/constants';
import type { WeaponId } from '@shared/config/weapons';
import { PilotModel, createPilotGeometry, disposePilotGeometry, type PilotGeometry } from './PilotModel';

export interface AvatarView {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  status: number;
  flags: number;
}

export interface AvatarRosterEntry {
  id: string;
  name: string;
  color: string;
  loadout?: WeaponId;
}

interface AvatarEntry {
  id: string;
  color: string;
  loadout?: WeaponId;
  group: THREE.Group;
  model: PilotModel;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  renderX: number;
  renderY: number;
  renderZ: number;
  renderYaw: number;
  speed: number;
  visible: boolean;
}

/**
 * Live bodies use the exact same visual body as echoes. No nameplates,
 * health bars, rings, trails or live/echo labels are rendered.
 */
export class LiveAvatars {
  private scene: THREE.Scene;
  private roster = new Map<string, AvatarRosterEntry>();
  private entries = new Map<string, AvatarEntry>();
  private geo: PilotGeometry = createPilotGeometry();
  private debugVisible = true;
  private cheap = false;

  constructor(scene: THREE.Scene, cheap = false) {
    this.scene = scene;
    this.cheap = cheap;
  }

  setRoster(roster: AvatarRosterEntry[]): void {
    this.roster.clear();
    for (const r of roster) this.roster.set(r.id, r);
    for (const [id, entry] of this.entries) {
      const next = this.roster.get(id);
      if (!next) continue;
      if (next.color !== entry.color) {
        entry.color = next.color;
        entry.model.setColor(next.color);
      }
      if (next.loadout !== entry.loadout) {
        entry.loadout = next.loadout;
        entry.model.setWeapon(next.loadout ?? null);
      }
    }
  }

  setSelf(_id: string): void {
    // Kept for API symmetry. Each client already omits its own live body.
  }

  private createEntry(id: string): AvatarEntry {
    const roster = this.roster.get(id);
    const color = roster?.color ?? '#9adfff';
    const group = new THREE.Group();
    const model = new PilotModel(this.geo, color, this.cheap);
    model.setWeapon(roster?.loadout ?? null);
    group.add(model.group);
    group.visible = false;
    this.scene.add(group);
    return {
      id,
      color,
      loadout: roster?.loadout,
      group,
      model,
      targetX: 0,
      targetY: 0,
      targetZ: 0,
      targetYaw: 0,
      renderX: 0,
      renderY: 0,
      renderZ: 0,
      renderYaw: 0,
      speed: 0,
      visible: false,
    };
  }

  update(dt: number, views: AvatarView[], selfId: string, cameraPos?: THREE.Vector3): void {
    const seen = new Set<string>();
    for (const view of views) {
      if (view.id === selfId) continue;
      seen.add(view.id);
      let entry = this.entries.get(view.id);
      if (!entry) {
        entry = this.createEntry(view.id);
        this.entries.set(view.id, entry);
      }
      const roster = this.roster.get(view.id);
      if (roster && roster.color !== entry.color) {
        entry.color = roster.color;
        entry.model.setColor(roster.color);
      }
      if (roster && roster.loadout !== entry.loadout) {
        entry.loadout = roster.loadout;
        entry.model.setWeapon(roster.loadout ?? null);
      }

      entry.targetX = view.x;
      entry.targetY = view.y;
      entry.targetZ = view.z;
      entry.targetYaw = view.yaw;

      if (view.status === STATUS.DEAD) {
        if (entry.visible) {
          entry.visible = false;
          entry.group.visible = false;
        }
        continue;
      }

      if (!entry.visible) {
        entry.visible = true;
        entry.group.visible = this.debugVisible;
        entry.renderX = view.x;
        entry.renderY = view.y;
        entry.renderZ = view.z;
        entry.renderYaw = view.yaw;
      }

      const blend = Math.min(1, dt * 14);
      const dx = entry.targetX - entry.renderX;
      const dz = entry.targetZ - entry.renderZ;
      entry.renderX += dx * blend;
      entry.renderY += (entry.targetY - entry.renderY) * Math.min(1, dt * 16);
      entry.renderZ += dz * blend;
      entry.renderYaw = lerpAngle(entry.renderYaw, entry.targetYaw, Math.min(1, dt * 14));
      const dist = Math.hypot(dx, dz) / Math.max(dt, 0.001);
      entry.speed += (Math.min(dist, 12) - entry.speed) * Math.min(1, dt * 8);

      entry.group.position.set(entry.renderX, entry.renderY, entry.renderZ);
      entry.group.rotation.y = entry.renderYaw;
      entry.model.animate(dt, entry.speed, view.flags);
      if (cameraPos) {
        const distance = cameraPos.distanceTo(entry.group.position);
        entry.model.setLod(distance > 48 ? 2 : distance > 22 ? 1 : 0);
      }
      if (!this.debugVisible) entry.group.visible = false;
    }

    for (const [id, entry] of [...this.entries]) {
      if (!seen.has(id)) {
        if (entry.visible) {
          entry.visible = false;
          entry.group.visible = false;
        }
        if (!this.roster.has(id)) {
          this.scene.remove(entry.group);
          entry.model.dispose();
          this.entries.delete(id);
        }
      }
    }
  }

  audit(): { id: string; visible: boolean; ownerLabel: boolean; material: string }[] {
    return [...this.entries.values()].map((e) => ({
      id: e.id,
      visible: e.group.visible,
      ownerLabel: false,
      material: e.model.suitMat.type,
    }));
  }

  setDebugVisible(v: boolean): void {
    this.debugVisible = v;
    for (const e of this.entries.values()) e.group.visible = v && e.visible;
  }

  clear(): void {
    for (const [, entry] of this.entries) {
      this.scene.remove(entry.group);
      entry.model.dispose();
    }
    this.entries.clear();
  }

  dispose(): void {
    this.clear();
    disposePilotGeometry(this.geo);
  }
}
