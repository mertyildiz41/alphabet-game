import { Chunk } from './chunk.js';
/**
 * Generates terrain for a single chunk column. This function is
 * deterministic, so both client and server produce identical chunks
 * given the same inputs.
 */
export declare function generateChunk(cx: number, cz: number): Chunk;
/**
 * Maintains a collection of loaded chunks. Used on both
 * client (for rendering) and server (for authoritative state).
 */
export declare class ChunkMap {
    private chunks;
    static key(cx: number, cz: number): string;
    has(cx: number, cz: number): boolean;
    get(cx: number, cz: number): Chunk | undefined;
    set(cx: number, cz: number, chunk: Chunk): void;
    getOrCreate(cx: number, cz: number): Chunk;
    getLoadedChunks(): Chunk[];
    getLoadedPositions(): Array<[number, number]>;
    delete(cx: number, cz: number): boolean;
}
//# sourceMappingURL=world.d.ts.map