import * as THREE from 'three';
import { STATUS, clamp, lerpAngle } from '@shared/constants';
import { makeTextSprite } from './Materials';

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
}

interface AvatarEntry {
  id: string;
  name: string;
  color: string;
  group: THREE.Group;
  body: THREE.Group;
  legL: THREE.Object3D;
  legR: THREE.Object3D;
  armL: THREE.Object3D;
  armR: THREE.Object3D;
  trimMat: THREE.MeshStandardMaterial;
  label: THREE.Sprite;
  labelMat: THREE.SpriteMaterial;
  targetX: number;
  targetY: number;
  targetZ: number;
  targetYaw: number;
  renderX: number;
  renderY: number;
  renderZ: number;
  renderYaw: number;
  speed: number;
  walkPhase: number;
  visible: boolean;
  labelKey: string;
}

function partsGeometry() {
  return {
    torso: new THREE.CapsuleGeometry(0.22, 0.44, 4, 10),
    head: new THREE.SphereGeometry(0.17, 14, 10),
    shoulder: new THREE.BoxGeometry(0.58, 0.12, 0.22),
    arm: new THREE.CapsuleGeometry(0.06, 0.38, 4, 8),
    leg: new THREE.CapsuleGeometry(0.085, 0.48, 4, 8),
    chest: new THREE.BoxGeometry(0.18, 0.16, 0.05),
  };
}

export class LiveAvatars {
  private scene: THREE.Scene;
  private roster = new Map<string, AvatarRosterEntry>();
  private entries = new Map<string, AvatarEntry>();
  private geo = partsGeometry();
  private suitMat: THREE.MeshStandardMaterial;
  private headMat: THREE.MeshStandardMaterial;
  private disposables: { dispose: () => void }[] = [];
  private selfId = '';
  private debugVisible = true;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    (Object.values(this.geo) as THREE.BufferGeometry[]).forEach((g) => this.disposables.push(g));
    this.suitMat = new THREE.MeshStandardMaterial({
      color: 0x1b242e,
      metalness: 0.5,
      roughness: 0.45,
      transparent: true,
      opacity: 0.5,
      depthWrite: true,
    });
    this.headMat = new THREE.MeshStandardMaterial({
      color: 0x2a3540,
      metalness: 0.2,
      roughness: 0.6,
      transparent: true,
      opacity: 0.55,
    });
    this.disposables.push(this.suitMat, this.headMat);
  }

  setRoster(roster: AvatarRosterEntry[]): void {
    this.roster.clear();
    for (const r of roster) this.roster.set(r.id, r);
  }

  setSelf(id: string): void {
    this.selfId = id;
  }

  private createEntry(id: string): AvatarEntry {
    const roster = this.roster.get(id);
    const name = roster?.name ?? 'PILOT';
    const color = roster?.color ?? '#9adfff';

    const group = new THREE.Group();
    const body = new THREE.Group();
    group.add(body);

    const trimMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(color).multiplyScalar(0.5),
      emissive: new THREE.Color(color),
      emissiveIntensity: 0.9,
      metalness: 0.4,
      roughness: 0.35,
      transparent: true,
      opacity: 0.8,
    });
    this.disposables.push(trimMat);

    const torso = new THREE.Mesh(this.geo.torso, this.suitMat);
    torso.position.y = 1.06;
    body.add(torso);
    const head = new THREE.Mesh(this.geo.head, this.headMat);
    head.position.y = 1.62;
    body.add(head);
    const shoulder = new THREE.Mesh(this.geo.shoulder, this.suitMat);
    shoulder.position.y = 1.34;
    body.add(shoulder);
    const chest = new THREE.Mesh(this.geo.chest, trimMat);
    chest.position.set(0, 1.14, -0.205);
    body.add(chest);

    const armL = new THREE.Group();
    armL.position.set(-0.32, 1.33, 0);
    const armLMesh = new THREE.Mesh(this.geo.arm, this.suitMat);
    armLMesh.position.y = -0.25;
    armL.add(armLMesh);
    body.add(armL);
    const armR = new THREE.Group();
    armR.position.set(0.32, 1.33, 0);
    const armRMesh = new THREE.Mesh(this.geo.arm, this.suitMat);
    armRMesh.position.y = -0.25;
    armR.add(armRMesh);
    body.add(armR);

    const legL = new THREE.Group();
    legL.position.set(-0.12, 0.82, 0);
    const legLMesh = new THREE.Mesh(this.geo.leg, this.suitMat);
    legLMesh.position.y = -0.33;
    legL.add(legLMesh);
    body.add(legL);
    const legR = new THREE.Group();
    legR.position.set(0.12, 0.82, 0);
    const legRMesh = new THREE.Mesh(this.geo.leg, this.suitMat);
    legRMesh.position.y = -0.33;
    legR.add(legRMesh);
    body.add(legR);

    const label = makeTextSprite(name, color, { sub: 'LIVE // PHASED' });
    label.position.y = 2.08;
    label.scale.set(1.9, 0.44, 1);
    (label.material as THREE.SpriteMaterial).opacity = 0.48;
    group.add(label);

    group.visible = false;
    this.scene.add(group);
    return {
      id,
      name,
      color,
      group,
      body,
      legL,
      legR,
      armL,
      armR,
      trimMat,
      label,
      labelMat: label.material as THREE.SpriteMaterial,
      targetX: 0,
      targetY: 0,
      targetZ: 0,
      targetYaw: 0,
      renderX: 0,
      renderY: 0,
      renderZ: 0,
      renderYaw: 0,
      speed: 0,
      walkPhase: 0,
      visible: false,
      labelKey: `${name}|${color}`,
    };
  }

  update(dt: number, views: AvatarView[], selfId: string, cameraPos: THREE.Vector3, suppressLabels?: Set<string>): void {
    this.selfId = selfId;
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
      if (roster && `${roster.name}|${roster.color}` !== entry.labelKey) {
        entry.group.remove(entry.label);
        entry.labelMat.dispose();
        if (entry.labelMat.map) entry.labelMat.map.dispose();
        const label = makeTextSprite(roster.name, roster.color, { sub: 'LIVE // PHASED' });
        label.position.y = 2.08;
        label.scale.set(1.9, 0.44, 1);
        entry.group.add(label);
        entry.label = label;
        entry.labelMat = label.material as THREE.SpriteMaterial;
        entry.name = roster.name;
        entry.color = roster.color;
        entry.trimMat.color.set(new THREE.Color(roster.color).multiplyScalar(0.5));
        entry.trimMat.emissive.set(roster.color);
        entry.labelKey = `${roster.name}|${roster.color}`;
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
      const crouched = (view.flags & 8) !== 0;
      entry.body.scale.y += ((crouched ? 0.78 : 1) - entry.body.scale.y) * Math.min(1, dt * 10);

      entry.walkPhase += dt * (2 + entry.speed * 1.6);
      const speedK = clamp(entry.speed / 6, 0, 1);
      const swing = Math.sin(entry.walkPhase) * 0.55 * speedK;
      entry.legL.rotation.x = swing;
      entry.legR.rotation.x = -swing;
      entry.armL.rotation.x = -swing * 0.7;
      entry.armR.rotation.x = swing * 0.7;

      const camDist = cameraPos.distanceTo(entry.group.position);
      const fade = clamp(1.2 - camDist / 45, 0, 1);
      const suppressed = suppressLabels?.has(view.id) ?? false;
      entry.labelMat.opacity = suppressed ? 0 : 0.42 * fade;
      entry.label.visible = !suppressed && fade > 0.03;
      if (!this.debugVisible) entry.group.visible = false;
    }

    for (const [id, entry] of [...this.entries]) {
      if (!seen.has(id)) {
        if (entry.visible) {
          entry.visible = false;
          entry.group.visible = false;
        }
        // Keep entries for reconnects within the match; prune if roster loses them.
        if (!this.roster.has(id)) {
          this.scene.remove(entry.group);
          entry.trimMat.dispose();
          entry.labelMat.dispose();
          if (entry.labelMat.map) entry.labelMat.map.dispose();
          this.entries.delete(id);
        }
      }
    }
  }

  setDebugVisible(v: boolean): void {
    this.debugVisible = v;
    for (const e of this.entries.values()) e.group.visible = v && e.visible;
  }

  clear(): void {
    for (const [, entry] of this.entries) {
      this.scene.remove(entry.group);
      entry.trimMat.dispose();
      entry.labelMat.dispose();
      if (entry.labelMat.map) entry.labelMat.map.dispose();
    }
    this.entries.clear();
  }

  dispose(): void {
    this.clear();
    for (const d of this.disposables) {
      try {
        d.dispose();
      } catch {
        /* ignore */
      }
    }
    this.disposables = [];
  }
}
