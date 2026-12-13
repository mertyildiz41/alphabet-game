// Client-side chunk storage and mesh management.

import * as THREE from 'three';
import { ChunkMap as CoreChunkMap, generateChunk } from '../core/world.js';
import { CHUNK_SIZE, CHUNK_HEIGHT } from '../core/constants.js';
import type { Chunk } from '../core/chunk.js';
import { buildChunkMesh } from './mesh-builder.js';

const STORAGE_KEY = 'minicraft_edits_v1';

export class ClientWorld {
  private chunks = new CoreChunkMap();
  private meshes: Map<string, THREE.Group> = new Map();
  private savedEdits: Map<string, number> = new Map();
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.loadSavedEdits();
  }

  private loadSavedEdits(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Record<string, number>;
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'number') this.savedEdits.set(k, v);
      }
    } catch {
      /* ignore corrupted storage */
    }
  }

  private persistEdits(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const obj: Record<string, number> = {};
      for (const [k, v] of this.savedEdits.entries()) {
        obj[k] = v;
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    } catch {
      /* storage full or unavailable */
    }
  }

  /** Clear locally saved edits and regenerate currently loaded chunks. */
  resetSavedEdits(): void {
    this.savedEdits.clear();
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    const positions = this.chunks.getLoadedPositions();
    for (const [cx, cz] of positions) {
      this.chunks.set(cx, cz, generateChunk(cx, cz));
    }
    for (const [cx, cz] of positions) {
      this.rebuildChunk(cx, cz);
    }
  }

  getChunk(cx: number, cz: number): Chunk | undefined {
    return this.chunks.get(cx, cz);
  }

  chunkExists(cx: number, cz: number): boolean {
    return this.chunks.has(cx, cz);
  }

  getBlock(x: number, y: number, z: number): number {
    if (y < 0 || y >= CHUNK_HEIGHT) return 0;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const bx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const bz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const chunk = this.chunks.get(cx, cz);
    if (!chunk) return 0;
    return chunk.getBlock(bx, y, bz);
  }

  loadChunk(cx: number, cz: number): void {
    if (this.chunks.has(cx, cz)) return;
    const chunk = generateChunk(cx, cz);
    // Re-apply any saved player block edits belonging to this chunk
    if (this.savedEdits.size > 0) {
      const minX = cx * CHUNK_SIZE;
      const maxX = minX + CHUNK_SIZE;
      const minZ = cz * CHUNK_SIZE;
      const maxZ = minZ + CHUNK_SIZE;
      for (const [k, blockId] of this.savedEdits.entries()) {
        const [wx, wy, wz] = k.split(',').map(Number);
        if (wx >= minX && wx < maxX && wz >= minZ && wz < maxZ && wy >= 0 && wy < CHUNK_HEIGHT) {
          chunk.setBlock(wx - minX, wy, wz - minZ, blockId);
        }
      }
    }
    this.chunks.set(cx, cz, chunk);
    this.buildMesh(cx, cz, chunk);

    // Existing neighbors were built assuming air here. Rebuild them so
    // their border faces against the new chunk are properly culled.
    const neighbors: Array<[number, number]> = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    for (const [dx, dz] of neighbors) {
      if (this.chunks.has(cx + dx, cz + dz)) {
        this.rebuildChunk(cx + dx, cz + dz);
      }
    }
  }

  unloadChunk(cx: number, cz: number): void {
    this.chunks.delete(cx, cz);
    this.removeMesh(cx, cz);
  }

  /**
   * Load chunks in a cone in front of the camera (60° half-angle on
   * each side) and a wider ring behind.  Only loads chunks whose vanilla
   * distance from the player is within `view`, so nothing is spawned
   * behind the player beyond the immediate surroundings needed for a
   * quick 180° look-around.
   */
  updateLoaded(
    centerCx: number,
    centerCz: number,
    view: number,
    unload: number,
    /** camera yaw in radians (0 = +Z, PI/2 = -X, etc). Fed from the game loop. */
    yaw: number,
  ): void {
    const cosCone = Math.cos(Math.PI / 3); // 60° half-angle
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);

    for (let dx = -view; dx <= view; dx++) {
      for (let dz = -view; dz <= view; dz++) {
        const d2 = dx * dx + dz * dz;
        if (d2 > view * view + view) continue;

        // Directional culling: chunks behind the player are only kept
        // for a look-around ring.
        const dot = (dx * fx + dz * fz) / Math.sqrt(Math.max(1e-6, d2));
        if (dot < cosCone && d2 > 2) continue;

        this.loadChunk(centerCx + dx, centerCz + dz);
      }
    }

    // Unload anything outside the unload radius.
    const toRemove: Array<[number, number]> = [];
    for (const key of this.meshes.keys()) {
      const [cx, cz] = key.split(',').map(Number);
      const ddx = cx - centerCx;
      const ddz = cz - centerCz;
      if (ddx * ddx + ddz * ddz > unload * unload) {
        toRemove.push([cx, cz]);
      }
    }
    for (const [cx, cz] of toRemove) {
      this.unloadChunk(cx, cz);
    }
  }

  /** Rebuild mesh for a chunk (after block changes). */
  rebuildChunk(cx: number, cz: number): void {
    const chunk = this.chunks.get(cx, cz);
    if (!chunk) return;
    this.removeMesh(cx, cz);
    this.buildMesh(cx, cz, chunk);
  }

  setBlock(x: number, y: number, z: number, blockId: number, persist = true): void {
    if (y < 0 || y >= CHUNK_HEIGHT) return;
    const cx = Math.floor(x / CHUNK_SIZE);
    const cz = Math.floor(z / CHUNK_SIZE);
    const bx = ((x % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const bz = ((z % CHUNK_SIZE) + CHUNK_SIZE) % CHUNK_SIZE;
    const chunk = this.chunks.get(cx, cz);
    if (!chunk) return;
    chunk.setBlock(bx, y, bz, blockId);
    if (persist) {
      this.savedEdits.set(`${x},${y},${z}`, blockId);
      this.persistEdits();
    }
    this.rebuildChunk(cx, cz);

    // A border edit may expose/occlude faces in the neighboring chunk.
    if (bx === 0) this.rebuildChunk(cx - 1, cz);
    if (bx === CHUNK_SIZE - 1) this.rebuildChunk(cx + 1, cz);
    if (bz === 0) this.rebuildChunk(cx, cz - 1);
    if (bz === CHUNK_SIZE - 1) this.rebuildChunk(cx, cz + 1);
  }

  private buildMesh(cx: number, cz: number, chunk: Chunk): void {
    const mesh = buildChunkMesh(chunk, (wx, wy, wz) => this.getBlock(wx, wy, wz));
    mesh.position.set(cx * CHUNK_SIZE, 0, cz * CHUNK_SIZE);
    this.scene.add(mesh);
    this.meshes.set(this.key(cx, cz), mesh);
  }

  private removeMesh(cx: number, cz: number): void {
    const key = this.key(cx, cz);
    const group = this.meshes.get(key);
    if (group) {
      this.scene.remove(group);
      // Dispose per-chunk geometries; materials are shared via TextureAtlas.
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
        }
      });
      this.meshes.delete(key);
    }
  }

  private key(cx: number, cz: number): string {
    return `${cx},${cz}`;
  }
}
