// DOM-based UI for hotbar, crosshair, inventory, and crafting.

import type { Inventory, InventorySlot } from './inventory.js';
import { BLOCK_NAMES, BLOCK_COLORS } from '../core/constants.js';
import { RECIPES, canCraft, type Recipe } from './crafting.js';

function hexColor(blockId: number): string {
  const c = BLOCK_COLORS[blockId];
  if (c === undefined) return '#888';
  return '#' + c.toString(16).padStart(6, '0');
}

function slotLabel(slot: InventorySlot | null): string {
  if (!slot) return '';
  const name = BLOCK_NAMES[slot.blockId] ?? '?';
  return name.length > 6 ? name.slice(0, 5) + '…' : name;
}

export class GameUI {
  private root: HTMLElement;
  private hotbar: HTMLElement | null = null;
  private crosshair: HTMLElement | null = null;
  private playTime: HTMLElement | null = null;
  private coordDisplay: HTMLElement | null = null;
  private funFact: HTMLElement | null = null;
  private craftingOverlay: HTMLElement | null = null;
  private craftingInventory: HTMLElement | null = null;
  private craftingList: HTMLElement | null = null;
  private escapeHandler: ((e: KeyboardEvent) => void) | null = null;
  public onSelectSlot: ((index: number) => void) | null = null;
  public onHideCrafting: (() => void) | null = null;
  private funFactMode = false;
  private funFacts: string[] = [
    'Stone forms from cooled lava deep underground!',
    'Trees need dirt to grow and water nearby.',
    'Coal is made from ancient plants that turned to rock.',
    'Iron ore is found in stone — use a furnace to smelt it!',
    'Sand turns to glass when melted.',
    'Clay is used to make bricks and pottery.',
    'Water flows downhill and finds its own path.',
    'Caves are formed by water dripping over thousands of years.',
    'Different materials have different colors and textures.',
    'Build in the mountains for the best views!',
  ];

  constructor(container: HTMLElement) {
    this.root = container;
    this.createStyles();
    this.createCrosshair();
    this.createHotbar();
    this.createPlayTime();
    this.createCoordDisplay();
  }

  update(inventory: Inventory): void {
    if (!this.hotbar) return;
    const slots = inventory.getHotbar();
    const items = this.hotbar.querySelectorAll('.hotbar-slot');

    items.forEach((el, i) => {
      const slot = slots[i];
      const slotEl = el as HTMLElement;
      if (slot) {
        slotEl.textContent = `${slotLabel(slot)}\n${slot.count}`;
        slotEl.style.whiteSpace = 'pre';
        slotEl.style.borderColor = i === inventory.selectedSlot ? '#fff' : 'transparent';
        slotEl.style.background = hexColor(slot.blockId);
        slotEl.style.color = '#fff';
        slotEl.style.textShadow = '0 1px 2px #000';
      } else {
        slotEl.textContent = '';
        slotEl.style.borderColor = 'transparent';
        slotEl.style.background = 'rgba(255,255,255,0.15)';
      }
    });
  }

  private createStyles(): void {
    const style = document.createElement('style');
    style.textContent = `
      .crosshair { position: absolute; top: 50%; left: 50%; width: 8px; height: 8px;
        background: rgba(255,255,255,0.8); border-radius: 50%; transform: translate(-50%,-50%);
        pointer-events: none; z-index: 10; }
      .hotbar { position: absolute; bottom: 16px; left: 50%; transform: translateX(-50%);
        display: flex; gap: 4px; padding: 4px; background: rgba(0,0,0,0.5); border-radius: 4px; }
      .hotbar-slot { width: 48px; height: 48px; border: 2px solid transparent; border-radius: 2px;
        background: rgba(255,255,255,0.15); color: #fff; font-size: 9px; display: flex;
        flex-direction: column; align-items: center; justify-content: center; text-align: center;
        overflow: hidden; line-height: 1.1; }
      .hotbar-slot.active { border-color: #fff; }

      .craft-overlay { position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%);
        display: flex; gap: 12px; padding: 16px; background: rgba(20,20,30,0.95); color: #fff;
        border-radius: 8px; z-index: 100; font-family: sans-serif; max-width: 86vw; }
      .craft-panel-title { font-weight: bold; margin-bottom: 8px; font-size: 14px; }
      .craft-list { display: flex; flex-direction: column; gap: 6px; width: 340px; }
      .craft-row { display: flex; align-items: center; gap: 8px; padding: 6px 8px;
        background: rgba(255,255,255,0.06); border-radius: 4px; }
      .craft-row[disabled] { opacity: 0.45; }
      .craft-ing-row { display: flex; align-items: center; gap: 4px; font-size: 11px; }
      .craft-swatch { width: 16px; height: 16px; border-radius: 2px; border: 1px solid #0004;
        display: inline-block; }
      .craft-arrow { margin: 0 2px; }
      .craft-btn { margin-left: auto; padding: 4px 10px; border: none; border-radius: 3px;
        cursor: pointer; background: #4caf50; color: #fff; font-size: 11px; }
      .craft-btn:disabled { background: #555; cursor: not-allowed; }
      .craft-inventory { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px;
        width: 240px; }
      .craft-inv-slot { font-size: 9px; padding: 3px; border-radius: 2px; color:#fff;
        text-shadow: 0 1px 2px #000; text-align:center; min-height: 36px;
        display:flex; flex-direction:column; justify-content:center; }
      .craft-close { position: absolute; top: 6px; right: 8px; cursor: pointer; color:#fff;
        font-size: 16px; }
      .play-time { position: absolute; top: 8px; right: 8px; color: #fff; font-family: monospace;
        font-size: 16px; text-shadow: 0 1px 2px #000; pointer-events: none; z-index: 10; }
      .coord-display { position: absolute; top: 8px; left: 8px; color: #fff; font-family: monospace;
        font-size: 14px; text-shadow: 0 1px 2px #000; pointer-events: none; z-index: 10; }
      .fun-fact { position: absolute; bottom: 60px; left: 50%; transform: translateX(-50%);
        color: #ffff80; font-family: sans-serif; font-size: 12px; text-shadow: 0 1px 2px #000;
        background: rgba(0,0,0,0.5); padding: 4px 8px; border-radius: 4px; max-width: 80%;
        text-align: center; pointer-events: none; z-index: 10; }
    `;
    document.head.appendChild(style);
  }

  private createCrosshair(): void {
    this.crosshair = document.createElement('div');
    this.crosshair.className = 'crosshair';
    this.root.appendChild(this.crosshair);
  }

  private createHotbar(): void {
    this.hotbar = document.createElement('div');
    this.hotbar.className = 'hotbar';
    for (let i = 0; i < 9; i++) {
      const slot = document.createElement('div');
      slot.className = 'hotbar-slot';
      // Tap/click a slot to select it (used on touch; also works with a mouse).
      slot.addEventListener('click', () => this.onSelectSlot?.(i));
      this.hotbar.appendChild(slot);
    }
    this.root.appendChild(this.hotbar);
  }

  private createPlayTime(): void {
    this.playTime = document.createElement('div');
    this.playTime.className = 'play-time';
    this.playTime.textContent = '00:00';
    this.root.appendChild(this.playTime);
  }

  private createCoordDisplay(): void {
    this.coordDisplay = document.createElement('div');
    this.coordDisplay.className = 'coord-display';
    this.coordDisplay.textContent = 'x: 0, y: 0, z: 0';
    this.root.appendChild(this.coordDisplay);
  }

  /** Set the play time display (elapsed time in seconds). */
  setPlayTime(seconds: number): void {
    if (!this.playTime) return;
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    this.playTime.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  /** Update coordinate display when looking at a block. */
  setCoords(x: number, y: number, z: number): void {
    if (!this.coordDisplay) return;
    this.coordDisplay.textContent = `x: ${Math.floor(x)}, y: ${Math.floor(y)}, z: ${Math.floor(z)}`;
  }

  /** Toggle the educational "fun fact" mode. */
  toggleFunFactMode(enabled: boolean): void {
    this.funFactMode = enabled;
    if (!enabled && this.funFact) {
      this.funFact.remove();
      this.funFact = null;
    }
  }

  /** Show a random fun fact. Called periodically in fun-fact mode. */
  showRandomFunFact(): void {
    if (!this.funFactMode) return;
    if (!this.funFact) {
      this.funFact = document.createElement('div');
      this.funFact.className = 'fun-fact';
      this.root.appendChild(this.funFact);
    }
    const fact = this.funFacts[Math.floor(Math.random() * this.funFacts.length)];
    this.funFact.textContent = fact;
  }

  /** Open the crafting overlay. Calls `onCraft(recipeIndex)` when a recipe is clicked. */
  showCrafting(inventory: Inventory, onCraft: (recipeIndex: number) => void): void {
    this.hideCrafting();

    const overlay = document.createElement('div');
    overlay.className = 'craft-overlay';

    const close = document.createElement('div');
    close.className = 'craft-close';
    close.textContent = '✕';
    close.addEventListener('click', () => this.hideCrafting());
    overlay.appendChild(close);

    // Keep clicks on the overlay from bubbling to <body> (whose click handler
    // re-locks the pointer) and free the pointer so the cursor can reach the
    // craft buttons. Pressing Escape closes the overlay.
    overlay.addEventListener('click', (e) => e.stopPropagation());
    if (document.pointerLockElement === document.body) {
      document.exitPointerLock();
    }
    this.escapeHandler = (e) => {
      if (e.key === 'Escape') this.hideCrafting();
    };
    window.addEventListener('keydown', this.escapeHandler);

    // --- Recipe list ---
    const listWrap = document.createElement('div');
    const title = document.createElement('div');
    title.className = 'craft-panel-title';
    title.textContent = 'Crafting';
    listWrap.appendChild(title);

    const list = document.createElement('div');
    list.className = 'craft-list';
    listWrap.appendChild(list);
    overlay.appendChild(listWrap);

    // --- Inventory summary ---
    const invWrap = document.createElement('div');
    const invTitle = document.createElement('div');
    invTitle.className = 'craft-panel-title';
    invTitle.textContent = 'Your items';
    invWrap.appendChild(invTitle);
    const invGrid = document.createElement('div');
    invGrid.className = 'craft-inventory';
    invWrap.appendChild(invGrid);
    overlay.appendChild(invWrap);

    this.root.appendChild(overlay);
    this.craftingOverlay = overlay;
    this.craftingList = list;
    this.craftingInventory = invGrid;

    const render = () => {
      this.renderRecipeList(inventory, onCraft, render);
      this.renderInventory(inventory);
    };
    render();
  }

  private renderRecipeList(
    inventory: Inventory,
    onCraft: (i: number) => void,
    rerender: () => void,
  ): void {
    if (!this.craftingList) return;
    this.craftingList.innerHTML = '';

    RECIPES.forEach((recipe: Recipe, index: number) => {
      const row = document.createElement('div');
      row.className = 'craft-row';

      // Ingredients → output preview.
      for (const ing of recipe.ingredients) {
        if (ing.count <= 0) continue;
        const cell = document.createElement('div');
        cell.className = 'craft-ing-row';
        const sw = document.createElement('span');
        sw.className = 'craft-swatch';
        sw.style.background = hexColor(ing.blockId);
        sw.title = BLOCK_NAMES[ing.blockId] ?? '';
        cell.appendChild(sw);
        cell.append(`${ing.count}`);
        row.appendChild(cell);
      }

      const arrow = document.createElement('span');
      arrow.className = 'craft-arrow';
      arrow.textContent = '→';
      row.appendChild(arrow);

      const out = document.createElement('div');
      out.className = 'craft-ing-row';
      const osw = document.createElement('span');
      osw.className = 'craft-swatch';
      osw.style.background = hexColor(recipe.output);
      out.appendChild(osw);
      out.append(`${recipe.outputCount} ${BLOCK_NAMES[recipe.output] ?? ''}`);
      row.appendChild(out);

      const have = canCraft(inventory, recipe);
      const btn = document.createElement('button');
      btn.className = 'craft-btn';
      btn.textContent = have ? 'Craft' : 'Need';
      btn.disabled = !have;
      btn.addEventListener('click', () => {
        onCraft(index);
        rerender();
      });
      row.appendChild(btn);
      if (!have) row.setAttribute('disabled', 'true');

      this.craftingList!.appendChild(row);
    });
  }

  private renderInventory(inventory: Inventory): void {
    if (!this.craftingInventory) return;
    this.craftingInventory.innerHTML = '';
    const slots = inventory.getSlots();
    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const el = document.createElement('div');
      el.className = 'craft-inv-slot';
      if (slot) {
        el.style.background = hexColor(slot.blockId);
        el.textContent = `${slotLabel(slot)}\n${slot.count}`;
        el.style.whiteSpace = 'pre';
      }
      this.craftingInventory.appendChild(el);
    }
  }

  hideCrafting(): void {
    const wasOpen = this.craftingOverlay !== null;
    if (this.escapeHandler) {
      window.removeEventListener('keydown', this.escapeHandler);
      this.escapeHandler = null;
    }
    if (this.craftingOverlay) {
      this.craftingOverlay.remove();
      this.craftingOverlay = null;
      this.craftingList = null;
      this.craftingInventory = null;
    }
    if (wasOpen) this.onHideCrafting?.();
  }

  isCraftingOpen(): boolean {
    return this.craftingOverlay !== null;
  }
}
