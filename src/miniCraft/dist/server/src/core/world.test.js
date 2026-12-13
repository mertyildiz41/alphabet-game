import { describe, it, expect } from 'vitest';
import { generateChunk } from './world.js';
import { BLOCK_IDS, CHUNK_HEIGHT, CHUNK_SIZE, SEA_LEVEL } from './constants.js';
describe('world generation', () => {
    it('is strictly deterministic for the same chunk coordinates', () => {
        const a = generateChunk(2, -3);
        const b = generateChunk(2, -3);
        expect(a.blocks).toEqual(b.blocks);
    });
    it('places bedrock across y=0', () => {
        const chunk = generateChunk(0, 0);
        for (let x = 0; x < CHUNK_SIZE; x++) {
            for (let z = 0; z < CHUNK_SIZE; z++) {
                expect(chunk.getBlock(x, 0, z)).toBe(BLOCK_IDS.BEDROCK);
            }
        }
    });
    it('generates water, trees, and underground ores across a region', () => {
        let waterCount = 0;
        let treeCount = 0;
        let oreCount = 0;
        for (let cx = -3; cx <= 3; cx++) {
            for (let cz = -3; cz <= 3; cz++) {
                const chunk = generateChunk(cx, cz);
                for (let y = 1; y < CHUNK_HEIGHT; y++) {
                    for (let z = 0; z < CHUNK_SIZE; z++) {
                        for (let x = 0; x < CHUNK_SIZE; x++) {
                            const id = chunk.getBlock(x, y, z);
                            if (id === BLOCK_IDS.WATER && y <= SEA_LEVEL)
                                waterCount++;
                            if (id === BLOCK_IDS.WOOD_LOG)
                                treeCount++;
                            if (id === BLOCK_IDS.COAL_ORE ||
                                id === BLOCK_IDS.IRON_ORE ||
                                id === BLOCK_IDS.GOLD_ORE ||
                                id === BLOCK_IDS.DIAMOND_ORE) {
                                oreCount++;
                            }
                        }
                    }
                }
            }
        }
        expect(waterCount).toBeGreaterThan(0);
        expect(treeCount).toBeGreaterThan(0);
        expect(oreCount).toBeGreaterThan(0);
    });
});
//# sourceMappingURL=world.test.js.map