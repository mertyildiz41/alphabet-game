// Chunk data structure and coordinate utilities

import { CHUNK_SIZE, CHUNK_HEIGHT } from './constants.js';
import type { BlockChange, ChunkPos } from './types.js';

/** Global block index within a flat chunk buffer. */
export function blockIndex(bx: number, by: number, bz: number): number {
  return bx + (bz * CHUNK_SIZE) + (by * CHUNK_SIZE * CHUNK_SIZE);
}

/** Map world x/z to chunk column coordinates. */
export function worldToChunk(wx: number, wz: number): ChunkPos {
  return {
    x: Math.floor(wx / CHUNK_SIZE),
    z: Math.floor(wz / CHUNK_SIZE),
  };
}

/** Map world x/z to local block coordinates within a chunk. */
export function worldToBlock(wx: number, wz: number): { bx: number; bz: number } {
  const mod = (a: number, m: number) => ((a % m) + m) % m;
  return { bx: mod(wx, CHUNK_SIZE), bz: mod(wz, CHUNK_SIZE) };
}

/** Chunk-to-world offset. */
export function chunkWorldOffset(cp: ChunkPos): [number, number] {
  return [cp.x * CHUNK_SIZE, cp.z * CHUNK_SIZE];
}

/**
 * Immutable chunk data with copy-on-write block access.
 * Use `withBlock` to produce a new chunk with a single block changed.
 */
export class Chunk {
  public readonly blocks: Uint8Array;
  public readonly cx: number;
  public readonly cz: number;

  constructor(cx: number, cz: number, blocks?: Uint8Array) {
    this.cx = cx;
    this.cz = cz;
    this.blocks = blocks ?? new Uint8Array(CHUNK_SIZE * CHUNK_HEIGHT * CHUNK_SIZE);
  }

  getBlock(bx: number, by: number, bz: number): number {
    return this.blocks[blockIndex(bx, by, bz)];
  }

  setBlock(bx: number, by: number, bz: number, id: number): void {
    this.blocks[blockIndex(bx, by, bz)] = id;
  }

  withBlock(bx: number, by: number, bz: number, id: number): Chunk {
    const copy = Uint8Array.from(this.blocks);
    copy[blockIndex(bx, by, bz)] = id;
    return new Chunk(this.cx, this.cz, copy);
  }

  applyChanges(changes: BlockChange[]): Chunk {
    if (changes.length === 0) return this.clone();
    let next = this.clone();
    for (const c of changes) {
      next = next.withBlock(c.x, c.y, c.z, c.blockId);
    }
    return next;
  }

  clone(): Chunk {
    return new Chunk(this.cx, this.cz, Uint8Array.from(this.blocks));
  }
}
