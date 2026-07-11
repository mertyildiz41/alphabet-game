// Chunk data structure and coordinate utilities
import { CHUNK_SIZE, CHUNK_HEIGHT } from './constants.js';
/** Global block index within a flat chunk buffer. */
export function blockIndex(bx, by, bz) {
    return bx + (bz * CHUNK_SIZE) + (by * CHUNK_SIZE * CHUNK_SIZE);
}
/** Map world x/z to chunk column coordinates. */
export function worldToChunk(wx, wz) {
    return {
        x: Math.floor(wx / CHUNK_SIZE),
        z: Math.floor(wz / CHUNK_SIZE),
    };
}
/** Map world x/z to local block coordinates within a chunk. */
export function worldToBlock(wx, wz) {
    const mod = (a, m) => ((a % m) + m) % m;
    return { bx: mod(wx, CHUNK_SIZE), bz: mod(wz, CHUNK_SIZE) };
}
/** Chunk-to-world offset. */
export function chunkWorldOffset(cp) {
    return [cp.x * CHUNK_SIZE, cp.z * CHUNK_SIZE];
}
/**
 * Immutable chunk data with copy-on-write block access.
 * Use `withBlock` to produce a new chunk with a single block changed.
 */
export class Chunk {
    blocks;
    cx;
    cz;
    constructor(cx, cz, blocks) {
        this.cx = cx;
        this.cz = cz;
        this.blocks = blocks ?? new Uint8Array(CHUNK_SIZE * CHUNK_HEIGHT * CHUNK_SIZE);
    }
    getBlock(bx, by, bz) {
        return this.blocks[blockIndex(bx, by, bz)];
    }
    setBlock(bx, by, bz, id) {
        this.blocks[blockIndex(bx, by, bz)] = id;
    }
    withBlock(bx, by, bz, id) {
        const copy = Uint8Array.from(this.blocks);
        copy[blockIndex(bx, by, bz)] = id;
        return new Chunk(this.cx, this.cz, copy);
    }
    applyChanges(changes) {
        if (changes.length === 0)
            return this.clone();
        let next = this.clone();
        for (const c of changes) {
            next = next.withBlock(c.x, c.y, c.z, c.blockId);
        }
        return next;
    }
    clone() {
        return new Chunk(this.cx, this.cz, Uint8Array.from(this.blocks));
    }
}
//# sourceMappingURL=chunk.js.map