export declare const CHUNK_SIZE = 16;
export declare const CHUNK_HEIGHT = 128;
export declare const SEA_LEVEL = 64;
export declare const BLOCK_IDS: {
    readonly AIR: 0;
    readonly GRASS: 1;
    readonly DIRT: 2;
    readonly STONE: 3;
    readonly COBBLESTONE: 4;
    readonly WOOD_PLANKS: 5;
    readonly LEAVES: 6;
    readonly WOOD_LOG: 7;
    readonly SAND: 8;
    readonly GRAVEL: 9;
    readonly COAL_ORE: 10;
    readonly IRON_ORE: 11;
    readonly GOLD_ORE: 12;
    readonly DIAMOND_ORE: 13;
    readonly CRAFTING_TABLE: 14;
    readonly FURNACE: 15;
    readonly GLASS: 16;
    readonly WATER: 17;
    readonly LAVA: 18;
    readonly BEDROCK: 19;
    readonly BRICKS: 20;
    readonly WOOL: 21;
    readonly CACTUS: 22;
    readonly GOLD_BLOCK: 23;
    readonly IRON_BLOCK: 24;
    readonly DIAMOND_BLOCK: 25;
    readonly OBSIDIAN: 26;
    readonly BOOKSHELF: 27;
    readonly MOSSY_STONE: 28;
    readonly STONE_BRICKS: 29;
    readonly CLAY: 30;
    readonly NETHERRACK: 31;
    readonly GLOWSTONE: 32;
    readonly PUMPKIN: 33;
    readonly MELON: 34;
    readonly SUGAR_CANE: 35;
    readonly TNT: 36;
    readonly GOLD_PLATE: 37;
    readonly IRON_PLATE: 38;
    readonly RED_SAND: 39;
    readonly TERRACOTTA: 40;
    readonly PRISMARINE: 41;
    readonly SEA_LANTERN: 42;
    readonly ICE: 43;
    readonly PACKED_ICE: 44;
    readonly SLIME_BLOCK: 45;
    readonly MYCELIUM: 46;
    readonly PODZOL: 47;
    readonly BASALT: 48;
    readonly BLACKSTONE: 49;
    readonly DEEPSLATE: 50;
};
export declare const BLOCK_NAMES: Record<number, string>;
export declare const BLOCK_COLORS: Record<number, number>;
/** Blocks you can see through — for mesh-culling, only these expose the
    face of a neighbor (all other blocks fully occlude). */
export declare const TRANSPARENT_BLOCKS: Set<number>;
/** A block fully hides the face of an adjacent block behind it. */
export declare function isOpaqueBlock(blockId: number): boolean;
/** Whether the block has collision (stops player movement). */
export declare function isSolidBlock(blockId: number): boolean;
//# sourceMappingURL=constants.d.ts.map