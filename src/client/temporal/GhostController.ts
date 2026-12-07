import * as THREE from 'three';
import { STATUS, clamp, lerpAngle } from '@shared/constants';
import type { WeaponId } from '@shared/config/weapons';
import { loopPoseAt } from '@shared/temporal/loopMath';
import type { LoopData } from '@shared/types';
import type { QualityProfile } from '../core/Renderer';
import { makeTextSprite } from '../world/Materials';
import { PilotModel, createPilotGeometry, disposePilotGeometry, type PilotGeometry } from '../world/PilotModel';

export interface GhostPlayerView {
  id: string;
  loopId: number;
  status: number;
  health: number;
}

export interface GhostRosterEntry {
  id: string;
  name: string;
  color: string;
  loadout?: WeaponId;
}

interface GhostEntry {
  id: string;
  name: string;
  color: string;
  loadout?: WeaponId;
  group: THREE.Group;
  model: PilotModel;
  loop: LoopData | null;
  pendingLoop: LoopData | null;
  hidden: boolean;
  revealUntil: number;
  flash: number;
  labelKey: string;
  ownerLabel: THREE.Sprite | null;
  ownerLabelMat: THREE.SpriteMaterial | null;
}

/**
 * Echo playback renderer.
 *
 * Echoes use the same PilotModel as live avatars. The only client-visible
 * additions are owner-only identification. Enemies get no name, health,
 * ring, trail, glow or materialification tell.
 */
export class GhostController {
  private scene: THREE.Scene;
  private profile: QualityProfile;
  private geo: PilotGeometry = createPilotGeometry();
  private entries = new Map<string, GhostEntry>();
  private roster = new Map<string, GhostRosterEntry>();
  private selfId = '';
  private debugVisible = true;

  constructor(scene: THREE.Scene, profile: QualityProfile) {
    this.scene = scene;
    this.profile = profile;
  }

  setRoster(roster: GhostRosterEntry[]): void {
    this.roster.clear();
    for (const r of roster) this.roster.set(r.id, r);
    for (const [id, entry] of this.entries) {
      const next = this.roster.get(id);
      if (!next) continue;
      if (next.color !== entry.color || next.name !== entry.name) {
        entry.color = next.color;
        entry.name = next.name;
        entry.model.setColor(next.color);
        this.refreshOwnerLabel(entry);
      }
      if (next.loadout !== entry.loadout) {
        entry.loadout = next.loadout;
        entry.model.setWeapon(next.loadout ?? null);
      }
    }
  }

  setSelf(id: string): void {
    this.selfId = id;
    for (const entry of this.entries.values()) this.refreshOwnerLabel(entry);
  }

  private makeOwnerLabel(entry: GhostEntry): THREE.Sprite {
    const label = makeTextSprite(entry.name, entry.color, { sub: 'YOUR ECHO' });
    label.position.y = 2.52;
    label.scale.set(2.8, 0.56, 1);
    (label.material as THREE.SpriteMaterial).opacity = 0.9;
    (label.material as THREE.SpriteMaterial).depthTest = true;
    entry.group.add(label);
    entry.ownerLabel = label;
    entry.ownerLabelMat = label.material as THREE.SpriteMaterial;
    entry.labelKey = `${entry.name}|${entry.color}`;
    return label;
  }

  private removeOwnerLabel(entry: GhostEntry): void {
    if (!entry.ownerLabel) return;
    entry.group.remove(entry.ownerLabel);
    entry.ownerLabelMat?.dispose();
    if (entry.ownerLabelMat?.map) entry.ownerLabelMat.map.dispose();
    entry.ownerLabel = null;
    entry.ownerLabelMat = null;
  }

  private refreshOwnerLabel(entry: GhostEntry): void {
    const shouldShow = entry.id === this.selfId;
    const key = `${entry.name}|${entry.color}`;
    if (!shouldShow) {
      this.removeOwnerLabel(entry);
      return;
    }
    if (!entry.ownerLabel || entry.labelKey !== key) {
      this.removeOwnerLabel(entry);
      this.makeOwnerLabel(entry);
    }
  }

  private createEntry(view: GhostPlayerView): GhostEntry {
    const roster = this.roster.get(view.id);
    const name = roster?.name ?? 'PILOT';
    const color = roster?.color ?? '#37f0ff';
    const group = new THREE.Group();
    const model = new PilotModel(this.geo, color, this.profile.cheapMaterials);
    model.setWeapon(roster?.loadout ?? null);
    group.add(model.group);
    group.visible = false;
    this.scene.add(group);
    const entry: GhostEntry = {
      id: view.id,
      name,
      color,
      loadout: roster?.loadout,
      group,
      model,
      loop: null,
      pendingLoop: null,
      hidden: true,
      revealUntil: 0,
      flash: 0,
      labelKey: '',
      ownerLabel: null,
      ownerLabelMat: null,
    };
    this.refreshOwnerLabel(entry);
    return entry;
  }

  update(
    dt: number,
    serverNow: number,
    views: GhostPlayerView[],
    loops: Map<number, LoopData>,
    selfId: string,
    cameraPos: THREE.Vector3,
  ): void {
    this.selfId = selfId;
    const viewMap = new Map<string, GhostPlayerView>();
    for (const v of views) viewMap.set(v.id, v);

    for (const [id, entry] of this.entries) {
      if (!viewMap.has(id)) {
        entry.hidden = true;
        entry.group.visible = false;
        if (this.roster.size > 0 && !this.roster.has(id)) this.removeEntry(id);
      }
    }

    for (const view of views) {
      let entry = this.entries.get(view.id);
      if (!entry) {
        entry = this.createEntry(view);
        this.entries.set(view.id, entry);
      }
      const roster = this.roster.get(view.id);
      if (roster && (roster.name !== entry.name || roster.color !== entry.color)) {
        entry.name = roster.name;
        entry.color = roster.color;
        entry.model.setColor(roster.color);
        this.refreshOwnerLabel(entry);
      }
      if (roster && roster.loadout !== entry.loadout) {
        entry.loadout = roster.loadout;
        entry.model.setWeapon(roster.loadout ?? null);
      }

      const loop = view.loopId > 0 ? loops.get(view.loopId) : undefined;
      const isActive = view.status === STATUS.ACTIVE && !!loop;

      if (!isActive) {
        entry.hidden = true;
        entry.group.visible = false;
        entry.loop = null;
        entry.pendingLoop = null;
        continue;
      }

      // Keep the old loop alive until the new one activates.
      if (!entry.loop || entry.loop.id !== loop.id) {
        if (serverNow + 4 < loop.startTime && entry.loop) {
          entry.pendingLoop = loop;
        } else if (serverNow + 4 >= loop.startTime) {
          entry.loop = loop;
          entry.pendingLoop = null;
        }
      }
      if (entry.pendingLoop && serverNow + 4 >= entry.pendingLoop.startTime) {
        entry.loop = entry.pendingLoop;
        entry.pendingLoop = null;
      }
      if (!entry.loop || serverNow + 4 < entry.loop.startTime) {
        entry.hidden = true;
        entry.group.visible = false;
        continue;
      }

      const pose = loopPoseAt(entry.loop, serverNow);
      entry.hidden = false;
      entry.group.visible = this.debugVisible;
      entry.group.position.set(pose.x, pose.y, pose.z);
      entry.group.rotation.y = lerpAngle(entry.group.rotation.y, pose.yaw, Math.min(1, dt * 14));

      // Deterministic animation from the recorded speed/flags; no random phase.
      const phase = (pose.elapsed / 1000) * (2.2 + Math.min(pose.speed, 10) * 1.7);
      entry.model.animate(dt, pose.speed, pose.flags, phase);
      const distance = cameraPos.distanceTo(entry.group.position);
      entry.model.setLod(distance > 52 ? 2 : distance > 24 ? 1 : 0);
      entry.flash = Math.max(0, entry.flash - dt * 4.5);
      entry.model.trimMat.emissiveIntensity = entry.flash > 0 ? 1.05 + entry.flash * 2.4 : 1.05;

      const scanning = serverNow < entry.revealUntil;
      const depthTest = !scanning;
      entry.model.setDepthTest(depthTest);
      if (entry.ownerLabelMat) entry.ownerLabelMat.depthTest = depthTest;

      if (entry.ownerLabel) {
        const dist = cameraPos.distanceTo(entry.group.position);
        const fade = clamp(1.3 - dist / 70, 0, 1);
        entry.ownerLabelMat!.opacity = 0.9 * fade;
        entry.ownerLabel.visible = fade > 0.02;
      }
    }
  }

  audit(): { id: string; self: boolean; visible: boolean; ownerLabel: boolean; material: string; trail: boolean; ring: boolean }[] {
    return [...this.entries.values()].map((e) => ({
      id: e.id,
      self: e.id === this.selfId,
      visible: e.group.visible,
      ownerLabel: !!e.ownerLabel,
      material: e.model.suitMat.type,
      trail: false,
      ring: false,
    }));
  }

  setDebugVisible(v: boolean): void {
    this.debugVisible = v;
    for (const e of this.entries.values()) {
      e.group.visible = v && !e.hidden;
    }
  }

  flashHit(id: string): void {
    const e = this.entries.get(id);
    if (e) e.flash = 1;
  }

  startDeath(id: string): void {
    const e = this.entries.get(id);
    if (!e) return;
    e.hidden = true;
    e.group.visible = false;
  }

  reveal(playerIds: string[], untilServerTime: number): void {
    for (const id of playerIds) {
      const e = this.entries.get(id);
      if (e) e.revealUntil = untilServerTime;
    }
  }

  getPose(id: string, serverNow: number): { x: number; y: number; z: number } | null {
    const e = this.entries.get(id);
    if (!e || !e.loop) return null;
    if (serverNow + 4 < e.loop.startTime) return null;
    const p = loopPoseAt(e.loop, serverNow);
    return { x: p.x, y: p.y, z: p.z };
  }

  removePlayer(id: string): void {
    this.removeEntry(id);
  }

  private removeEntry(id: string): void {
    const e = this.entries.get(id);
    if (!e) return;
    this.scene.remove(e.group);
    this.removeOwnerLabel(e);
    e.model.dispose();
    this.entries.delete(id);
  }

  clear(): void {
    for (const id of [...this.entries.keys()]) this.removeEntry(id);
  }

  dispose(): void {
    this.clear();
    disposePilotGeometry(this.geo);
  }
}
