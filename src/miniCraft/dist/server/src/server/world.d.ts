import type { Player } from './player.js';
export declare class ServerWorld {
    private chunks;
    private modifications;
    getBlock(x: number, y: number, z: number): number;
    setBlock(x: number, y: number, z: number, blockId: number): void;
    getChunkBlocks(cx: number, cz: number): number[] | null;
    createPlayer(): Player;
    removePlayer(_id: string): void;
}
//# sourceMappingURL=world.d.ts.map