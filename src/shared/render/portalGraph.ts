/**
 * Room/portal graph for structured-map visibility planning.
 *
 * This is the M0 graph layer: it answers which rooms are connected to the
 * current room and can be reached through up to N portals. The renderer will
 * combine this candidate set with portal/frustum tests in M1 before toggling
 * room groups, so this module does not claim to be a complete occlusion culler.
 */

export interface PortalRoom {
  id: string;
}

export interface PortalLink {
  /** Room on one side of the portal. */
  a: string;
  /** Room on the other side. */
  b: string;
}

export class PortalGraph {
  private readonly rooms = new Set<string>();
  private readonly adjacency = new Map<string, Set<string>>();

  constructor(rooms: readonly PortalRoom[], links: readonly PortalLink[]) {
    for (const room of rooms) {
      this.rooms.add(room.id);
      this.adjacency.set(room.id, new Set());
    }
    for (const link of links) {
      if (!this.rooms.has(link.a) || !this.rooms.has(link.b) || link.a === link.b) continue;
      this.adjacency.get(link.a)?.add(link.b);
      this.adjacency.get(link.b)?.add(link.a);
    }
  }

  hasRoom(id: string): boolean {
    return this.rooms.has(id);
  }

  neighbors(id: string): string[] {
    return [...(this.adjacency.get(id) ?? [])];
  }

  /** Breadth-first candidate room set, including the start room. */
  visibleRooms(startId: string, maxDepth = 3): string[] {
    if (!this.rooms.has(startId) || maxDepth < 0) return [];
    const seen = new Set<string>([startId]);
    let frontier = [startId];
    for (let depth = 0; depth < maxDepth && frontier.length > 0; depth++) {
      const next: string[] = [];
      for (const room of frontier) {
        for (const neighbor of this.adjacency.get(room) ?? []) {
          if (seen.has(neighbor)) continue;
          seen.add(neighbor);
          next.push(neighbor);
        }
      }
      frontier = next;
    }
    return [...seen];
  }

  /** True when both rooms are connected through any number of portals. */
  connected(a: string, b: string): boolean {
    if (!this.rooms.has(a) || !this.rooms.has(b)) return false;
    return this.visibleRooms(a, this.rooms.size).includes(b);
  }
}
