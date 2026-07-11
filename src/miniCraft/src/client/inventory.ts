// Player inventory and hotbar management.

import { BLOCK_IDS } from '../core/constants.js';

const INVENTORY_SIZE = 36; // 9 hotbar + 27 inventory
const HOTBAR_SIZE = 9;
const MAX_STACK = 64;

export interface InventorySlot {
  blockId: number;
  count: number;
}

export class Inventory {
  private slots: (InventorySlot | null)[] = Array(INVENTORY_SIZE).fill(null);
  public selectedSlot = 0;

  constructor() {
    // Start with a modest survival-ish kit so the player can experiment
    // before going out to mine. Generous enough to not feel stranded.
    const start: Array<[number, number]> = [
      [BLOCK_IDS.WOOD_LOG, 16],
      [BLOCK_IDS.WOOD_PLANKS, 16],
      [BLOCK_IDS.STONE, 8],
      [BLOCK_IDS.DIRT, 8],
      [BLOCK_IDS.GRASS, 8],
    ];
    for (const [id, count] of start) {
      this.addItem(id, count);
    }
  }

  getHotbarSlot(index: number): InventorySlot | null {
    if (index < 0 || index >= HOTBAR_SIZE) return null;
    return this.slots[index];
  }

  getSelectedItem(): InventorySlot | null {
    return this.getHotbarSlot(this.selectedSlot);
  }

  selectSlot(index: number): void {
    if (index < 0) index = HOTBAR_SIZE - 1;
    if (index >= HOTBAR_SIZE) index = 0;
    this.selectedSlot = index;
  }

  /** Total count of a block across all slots. */
  count(blockId: number): number {
    let total = 0;
    for (const slot of this.slots) {
      if (slot?.blockId === blockId) total += slot.count;
    }
    return total;
  }

  /** Add items to the first matching stack(s), then empty slots. */
  addItem(blockId: number, count = 1): void {
    let remaining = count;
    for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
      const slot = this.slots[i];
      if (slot?.blockId === blockId && slot.count < MAX_STACK) {
        const add = Math.min(MAX_STACK - slot.count, remaining);
        slot.count += add;
        remaining -= add;
      }
    }
    for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
      if (this.slots[i] === null) {
        const add = Math.min(MAX_STACK, remaining);
        this.slots[i] = { blockId, count: add };
        remaining -= add;
      }
    }
  }

  /** Remove up to `count` of a block. Returns the number actually removed. */
  removeItem(blockId: number, count = 1): number {
    let remaining = count;
    for (let i = 0; i < INVENTORY_SIZE && remaining > 0; i++) {
      const slot = this.slots[i];
      if (slot?.blockId === blockId) {
        const take = Math.min(slot.count, remaining);
        slot.count -= take;
        remaining -= take;
        if (slot.count === 0) this.slots[i] = null;
      }
    }
    return count - remaining;
  }

  /** Consume one of the selected hotbar item. Returns true if something was consumed. */
  consumeSelected(): boolean {
    const slot = this.slots[this.selectedSlot];
    if (!slot || slot.count <= 0) return false;
    slot.count -= 1;
    if (slot.count <= 0) this.slots[this.selectedSlot] = null;
    return true;
  }

  getSlots(): (InventorySlot | null)[] {
    return [...this.slots];
  }

  getHotbar(): (InventorySlot | null)[] {
    return this.slots.slice(0, HOTBAR_SIZE);
  }
}
