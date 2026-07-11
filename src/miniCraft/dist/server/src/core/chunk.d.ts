import type { BlockChange, ChunkPos } from './types.js';
/** Global block index within a flat chunk buffer. */
export declare function blockIndex(bx: number, by: number, bz: number): number;
/** Map world x/z to chunk column coordinates. */
export declare function worldToChunk(wx: number, wz: number): ChunkPos;
/** Map world x/z to local block coordinates within a chunk. */
export declare function worldToBlock(wx: number, wz: number): {
    bx: number;
    bz: number;
};
/** Chunk-to-world offset. */
export declare function chunkWorldOffset(cp: ChunkPos): [number, number];
/**
 * Immutable chunk data with copy-on-write block access.
 * Use `withBlock` to produce a new chunk with a single block changed.
 */
export declare class Chunk {
    readonly blocks: Uint8Array;
    readonly cx: number;
    readonly cz: number;
    constructor(cx: number, cz: number, blocks?: Uint8Array);
    getBlock(bx: number, by: number, bz: number): number;
    setBlock(bx: number, by: number, bz: number, id: number): void;
    withBlock(bx: number, by: number, bz: number, id: number): Chunk;
    applyChanges(changes: BlockChange[]): Chunk;
    clone(): Chunk;
}
//# sourceMappingURL=chunk.d.ts.map