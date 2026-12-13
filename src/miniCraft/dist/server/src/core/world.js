// World generation and chunk storage
import { CHUNK_SIZE, CHUNK_HEIGHT, SEA_LEVEL, BLOCK_IDS } from './constants.js';
import { Chunk } from './chunk.js';
import { fbm2D, noise2D, noise3D } from './noise.js';
/** Fast deterministic hash in [0, 1) for tree placement and height. */
function hash2D(x, z) {
    let h = (x * 374761393 + z * 668265263) ^ 0x5bf03635;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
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
            // Rolling hills + occasional dramatic peaks
            const baseNoise = fbm2D(wx, wz, 5, 0.5);
            const ridgeNoise = fbm2D(wx + 500, wz - 500, 3, 0.45);
            const hillBoost = ridgeNoise > 0.62 ? (ridgeNoise - 0.62) * 55 : 0;
            const terrainHeight = Math.min(CHUNK_HEIGHT - 12, Math.max(8, Math.floor(44 + baseNoise * 38 + hillBoost)));
            // Biome warmth for occasional sandy regions
            const biomeNoise = noise2D(wx + 1234, wz + 5678, 0.004);
            const isDesert = biomeNoise > 0.72;
            const isBeach = terrainHeight >= SEA_LEVEL - 2 && terrainHeight <= SEA_LEVEL + 2;
            const isUnderwater = terrainHeight < SEA_LEVEL;
            for (let y = 0; y < CHUNK_HEIGHT; y++) {
                if (y === 0 || (y <= 2 && hash2D(wx + y * 31, wz - y * 17) < 0.6)) {
                    chunk.setBlock(bx, y, bz, BLOCK_IDS.BEDROCK);
                }
                else if (y > terrainHeight) {
                    if (y <= SEA_LEVEL) {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.WATER);
                    }
                    else {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.AIR);
                    }
                }
                else if (y === terrainHeight) {
                    if (isUnderwater) {
                        // Underwater floor: mix of sand and clay
                        const clayNoise = noise2D(wx, wz, 0.08);
                        chunk.setBlock(bx, y, bz, clayNoise > 0.65 ? BLOCK_IDS.CLAY : BLOCK_IDS.SAND);
                    }
                    else if (isDesert || isBeach) {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.SAND);
                    }
                    else if (terrainHeight >= 86) {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.STONE);
                    }
                    else {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.GRASS);
                    }
                }
                else if (y > terrainHeight - 4) {
                    if (isDesert || isBeach || isUnderwater) {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.SAND);
                    }
                    else if (terrainHeight >= 86) {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.STONE);
                    }
                    else {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.DIRT);
                    }
                }
                else {
                    // Underground stone + 3D ore pockets by depth
                    const ore = noise3D(wx, y, wz, 0.14);
                    if (y < 22 && ore > 0.86) {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.DIAMOND_ORE);
                    }
                    else if (y < 36 && ore > 0.82) {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.GOLD_ORE);
                    }
                    else if (y < 54 && ore > 0.78) {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.IRON_ORE);
                    }
                    else if (y < 64 && ore > 0.74) {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.COAL_ORE);
                    }
                    else {
                        chunk.setBlock(bx, y, bz, BLOCK_IDS.STONE);
                    }
                }
            }
        }
    }
    // Deterministic trees & cacti (kept 2 blocks inside chunk edges so canopies stay in-chunk)
    for (let bx = 2; bx < CHUNK_SIZE - 2; bx += 3) {
        for (let bz = 2; bz < CHUNK_SIZE - 2; bz += 3) {
            const wx = baseX + bx;
            const wz = baseZ + bz;
            const roll = hash2D(wx, wz);
            const groundY = findGroundY(chunk, bx, bz);
            if (groundY <= SEA_LEVEL + 1 || groundY >= CHUNK_HEIGHT - 10)
                continue;
            const surface = chunk.getBlock(bx, groundY, bz);
            if (surface === BLOCK_IDS.GRASS && roll > 0.84) {
                const trunkHeight = 4 + Math.floor(hash2D(wx + 99, wz + 99) * 3); // 4..6
                placeTree(chunk, bx, groundY, bz, trunkHeight);
            }
            else if (surface === BLOCK_IDS.SAND && groundY > SEA_LEVEL + 2 && roll > 0.94) {
                const cactusHeight = 2 + Math.floor(hash2D(wx + 55, wz + 55) * 2); // 2..3
                for (let i = 1; i <= cactusHeight; i++) {
                    chunk.setBlock(bx, groundY + i, bz, BLOCK_IDS.CACTUS);
                }
            }
        }
    }
    return chunk;
}
function placeTree(chunk, trunkX, groundY, trunkZ, trunkHeight) {
    // Trunk
    for (let i = 1; i <= trunkHeight; i++) {
        chunk.setBlock(trunkX, groundY + i, trunkZ, BLOCK_IDS.WOOD_LOG);
    }
    // Lush layered canopy
    const leafStart = groundY + trunkHeight - 1;
    for (let dy = 0; dy <= 3; dy++) {
        const radius = dy === 3 ? 1 : 2;
        for (let dx = -radius; dx <= radius; dx++) {
            for (let dz = -radius; dz <= radius; dz++) {
                // Round off corners for a natural silhouette
                if (Math.abs(dx) === radius && Math.abs(dz) === radius && (dy === 0 || dy >= 2)) {
                    continue;
                }
                if (dx === 0 && dz === 0 && dy < 2)
                    continue;
                const lx = trunkX + dx;
                const ly = leafStart + dy;
                const lz = trunkZ + dz;
                if (lx >= 0 && lx < CHUNK_SIZE &&
                    lz >= 0 && lz < CHUNK_SIZE &&
                    ly >= 0 && ly < CHUNK_HEIGHT &&
                    chunk.getBlock(lx, ly, lz) === BLOCK_IDS.AIR) {
                    chunk.setBlock(lx, ly, lz, BLOCK_IDS.LEAVES);
                }
            }
        }
    }
}
function findGroundY(chunk, bx, bz) {
    for (let y = CHUNK_HEIGHT - 1; y >= 0; y--) {
        const b = chunk.getBlock(bx, y, bz);
        if (b !== BLOCK_IDS.AIR && b !== BLOCK_IDS.WATER)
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