// World generation and chunk storage
import { CHUNK_SIZE, CHUNK_HEIGHT, SEA_LEVEL, BLOCK_IDS } from './constants.js';
import { Chunk } from './chunk.js';
import { fbm2D } from './noise.js';
/**
 * Generates terrain for a single chunk column. This function is
 * deterministic, so both client and server produce identical chunks
 * given the same inputs.
 */
export function generateChunk(cx, cz) {
    const chunk = new Chunk(cx, cz);
    const baseX = cx * CHUNK_SIZE;
    const baseZ = cz * CHUNK_SIZE;
    for (let bx = 0; bx < CHUNK_SIZE; bx++) {
        for (let bz = 0; bz < CHUNK_SIZE; bz++) {
            const wx = baseX + bx;
            const wz = baseZ + bz;
            // Terrain height using fractal noise
            const heightNoise = fbm2D(wx, wz, 5, 0.5);
            const terrainHeight = Math.floor(30 + heightNoise * 60); // range ~30-90
            // Caves using 3D noise would go here; skipping for simplicity
            for (let y = 0; y < CHUNK_HEIGHT; y++) {
                if (y > terrainHeight) {
                    // Air above terrain
                    chunk.setBlock(bx, y, bz, BLOCK_IDS.AIR);
                }
                else if (y === terrainHeight) {
                    // Surface block
                    chunk.setBlock(bx, y, bz, BLOCK_IDS.GRASS);
                }
                else if (y > terrainHeight - 4) {
                    // Dirt layer
                    chunk.setBlock(bx, y, bz, BLOCK_IDS.DIRT);
                }
                else if (y > 2) {
                    // Stone with ore veins
                    const oreNoise = fbm2D(wx, wz, 7, 0.4);
                    if (oreNoise > 0.85) {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.DIAMOND_ORE);
                    }
                    else if (oreNoise > 0.75) {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.GOLD_ORE);
                    }
                    else if (oreNoise > 0.65) {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.IRON_ORE);
                    }
                    else if (oreNoise > 0.55) {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.COAL_ORE);
                    }
                    else {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.STONE);
                    }
                }
                else {
                    // Bedrock at bottom
                    chunk.setBlock(bx, y, bz, BLOCK_IDS.BEDROCK);
                }
            }
            // Sand beaches near water
            if (terrainHeight >= SEA_LEVEL - 2 && terrainHeight <= SEA_LEVEL + 2) {
                chunk.setBlock(bx, terrainHeight, bz, BLOCK_IDS.SAND);
            }
        }
    }
    // Simple tree generation (rare)
    const treeNoise = fbm2D(baseX, baseZ, 3, 0.5);
    if (treeNoise > 0.88) {
        generateTree(chunk, baseX, baseZ);
    }
    return chunk;
}
function generateTree(chunk, _cx, _cz) {
    const trunkX = 8; // center-ish
    const trunkZ = 8;
    const groundY = findGroundY(chunk, trunkX, trunkZ);
    if (groundY < 0)
        return;
    const trunkHeight = 4 + Math.floor(Math.random() * 3);
    // Trunk
    for (let i = 0; i < trunkHeight; i++) {
        chunk.setBlock(trunkX, groundY + 1 + i, trunkZ, BLOCK_IDS.WOOD_LOG);
    }
    // Leaves
    const leafStart = groundY + trunkHeight - 1;
    for (let y = 0; y < 3; y++) {
        for (let dx = -2; dx <= 2; dx++) {
            for (let dz = -2; dz <= 2; dz++) {
                if (Math.abs(dx) + Math.abs(dz) + y > 3)
                    continue;
                if (dx === 0 && dz === 0 && y < 2)
                    continue; // skip trunk spots
                chunk.setBlock(trunkX + dx, leafStart + y, trunkZ + dz, BLOCK_IDS.LEAVES);
            }
        }
    }
}
function findGroundY(chunk, bx, bz) {
    for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
        if (chunk.getBlock(bx, y, bz) !== 0)
            return y;
    }
    return -1;
}
/**
 * Maintains a collection of loaded chunks. Used on both
 * client (for rendering) and server (for authoritative state).
 */
export class ChunkMap {
    chunks = new Map();
    static key(cx, cz) {
        return `${cx},${cz}`;
    }
    has(cx, cz) {
        return this.chunks.has(ChunkMap.key(cx, cz));
    }
    get(cx, cz) {
        return this.chunks.get(ChunkMap.key(cx, cz));
    }
    set(cx, cz, chunk) {
        this.chunks.set(ChunkMap.key(cx, cz), chunk);
    }
    getOrCreate(cx, cz) {
        if (!this.has(cx, cz)) {
            this.set(cx, cz, generateChunk(cx, cz));
        }
        return this.chunks.get(ChunkMap.key(cx, cz));
    }
    getLoadedChunks() {
        return Array.from(this.chunks.values());
    }
    getLoadedPositions() {
        return Array.from(this.chunks.keys()).map(k => {
            const [cx, cz] = k.split(',').map(Number);
            return [cx, cz];
        });
    }
    delete(cx, cz) {
        return this.chunks.delete(ChunkMap.key(cx, cz));
    }
}
//# sourceMappingURL=world.js.map