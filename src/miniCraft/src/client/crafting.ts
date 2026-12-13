// Crafting recipes and crafting logic.
//
// Recipes are shapeless: a flat list of (blockId, count) ingredients and
// an (blockId, count) output. `craft()` checks the inventory has every
// ingredient, consumes them, and adds the output. Returns false if the
// player lacks something.

import { BLOCK_IDS } from '../core/constants.js';
import type { Inventory } from './inventory.js';

export interface Recipe {
  output: number;
  outputCount: number;
  ingredients: { blockId: number; count: number }[];
}

/** Available crafting recipes (shapeless). */
export const RECIPES: Recipe[] = [
  {
    output: BLOCK_IDS.WOOD_PLANKS,
    outputCount: 4,
    ingredients: [{ blockId: BLOCK_IDS.WOOD_LOG, count: 1 }],
  },
  {
    output: BLOCK_IDS.CRAFTING_TABLE,
    outputCount: 1,
    ingredients: [{ blockId: BLOCK_IDS.WOOD_PLANKS, count: 4 }],
  },
  {
    output: BLOCK_IDS.COBBLESTONE,
    outputCount: 1,
    ingredients: [{ blockId: BLOCK_IDS.STONE, count: 1 }],
  },
  {
    output: BLOCK_IDS.STONE_BRICKS,
    outputCount: 4,
    ingredients: [{ blockId: BLOCK_IDS.STONE, count: 4 }],
  },
  {
    output: BLOCK_IDS.GLASS,
    outputCount: 1,
    ingredients: [{ blockId: BLOCK_IDS.SAND, count: 1 }],
  },
  {
    output: BLOCK_IDS.BRICKS,
    outputCount: 4,
    ingredients: [{ blockId: BLOCK_IDS.CLAY, count: 4 }],
  },
  {
    output: BLOCK_IDS.BOOKSHELF,
    outputCount: 1,
    ingredients: [{ blockId: BLOCK_IDS.WOOD_PLANKS, count: 6 }],
  },
  {
    output: BLOCK_IDS.GLOWSTONE,
    outputCount: 2,
    ingredients: [
      { blockId: BLOCK_IDS.SAND, count: 2 },
      { blockId: BLOCK_IDS.COAL_ORE, count: 1 },
    ],
  },
  {
    output: BLOCK_IDS.WOOL,
    outputCount: 2,
    ingredients: [{ blockId: BLOCK_IDS.LEAVES, count: 4 }],
  },
];

/** Can the inventory satisfy every ingredient of this recipe? */
export function canCraft(inventory: Inventory, recipe: Recipe): boolean {
  for (const ing of recipe.ingredients) {
    if (ing.count <= 0) continue;
    if (inventory.count(ing.blockId) < ing.count) return false;
  }
  return true;
}

/** Consume ingredients and add the output. No-op if ingredients missing. */
export function craft(inventory: Inventory, recipe: Recipe): boolean {
  if (!canCraft(inventory, recipe)) return false;
  for (const ing of recipe.ingredients) {
    if (ing.count <= 0) continue;
    inventory.removeItem(ing.blockId, ing.count);
  }
  inventory.addItem(recipe.output, recipe.outputCount);
  return true;
}
