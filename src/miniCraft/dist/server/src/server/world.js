// Authoritative server world with chunk storage.
import { ChunkMap } from '../core/world.js';
import { CHUNK_HEIGHT } from '../core/constants.js';
export class ServerWorld {
    chunks = new ChunkMap();
    modifications = new Map(); // key: "x,y,z", value: blockId
    getBlock(x, y, z) {
        if (y < 0 || y >= CHUNK_HEIGHT)
            return 0;
        const cx = Math.floor(x / 16);
        const cz = Math.floor(z / 16);
        const bx = ((x % 16) + 16) % 16;
        const bz = ((z % 16) + 16) % 16;
        const chunk = this.chunks.getOrCreate(cx, cz);
        return chunk.getBlock(bx, y, bz);
    }
    setBlock(x, y, z, blockId) {
        if (y < 0 || y >= CHUNK_HEIGHT)
            return;
        const key = `${x},${y},${z}`;
        this.modifications.set(key, blockId);
        const cx = Math.floor(x / 16);
        const cz = Math.floor(z / 16);
        const chunk = this.chunks.getOrCreate(cx, cz);
        const bx = ((x % 16) + 16) % 16;
        const bz = ((z % 16) + 16) % 16;
        chunk.setBlock(bx, y, bz, blockId);
    }
    getChunkBlocks(cx, cz) {
        const chunk = this.chunks.getOrCreate(cx, cz);
        if (!chunk)
            return null;
        return Array.from(chunk.blocks);
    }
    createPlayer() {
        const id = `p_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        return {
            id,
            position: { x: 8, y: 70, z: 8 },
            rotation: { x: 0, y: 0, z: 0 },
            name: id,
            lastActivity: Date.now(),
        };
    }
    removePlayer(_id) {
        // Clean up when a player disconnects
    }
}
//# sourceMappingURL=world.js.map