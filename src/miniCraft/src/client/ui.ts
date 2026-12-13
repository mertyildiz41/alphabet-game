// DOM-based UI for hotbar, crosshair, status badges, crafting, and controls hint.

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
  return name.length > 7 ? name.slice(0, 6) + '…' : name;
}

export class GameUI {
  private root: HTMLElement;
  private hotbar: HTMLElement | null = null;
  private selectedLabel: HTMLElement | null = null;
  private crosshair: HTMLElement | null = null;
  private playTime: HTMLElement | null = null;
  private coordDisplay: HTMLElement | null = null;
  private statusBadges: HTMLElement | null = null;
  private controlsHint: HTMLElement | null = null;
  private toastEl: HTMLElement | null = null;
  private toastTimer: number | null = null;
  private funFact: HTMLElement | null = null;
  private craftingOverlay: HTMLElement | null = null;
  private craftingInventory: HTMLElement | null = null;
  private craftingList: HTMLElement | null = null;
  private escapeHandler: ((e: KeyboardEvent) => void) | null = null;
  public onSelectSlot: ((index: number) => void) | null = null;
  public onHideCrafting: (() => void) | null = null;
  public onResetWorld: (() => void) | null = null;
  private funFactMode = false;
  private lastSelectedName = '';
  private funFacts: string[] = [
    'Stone forms from cooled lava deep underground!',
    'Trees need dirt to grow and water nearby.',
    'Coal is made from ancient plants that turned to rock.',
    'Iron ore is found in stone — use a furnace to smelt it!',
    'Sand turns to glass when melted.',
    'Clay is found underwater and used to make bricks.',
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
    this.createStatusBadges();
    this.createControlsHint();
  }

  update(inventory: Inventory): void {
    if (!this.hotbar) return;
    const slots = inventory.getHotbar();
    const items = this.hotbar.querySelectorAll('.hotbar-slot');

    items.forEach((el, i) => {
      const slot = slots[i];
      const slotEl = el as HTMLElement;
      const isSelected = i === inventory.selectedSlot;
      slotEl.classList.toggle('active', isSelected);

      const numEl = slotEl.querySelector('.slot-num') as HTMLElement | null;
      const labelEl = slotEl.querySelector('.slot-name') as HTMLElement | null;
      const countEl = slotEl.querySelector('.slot-count') as HTMLElement | null;

      if (numEl) numEl.textContent = String(i + 1);

      if (slot) {
        if (labelEl) labelEl.textContent = slotLabel(slot);
        if (countEl) countEl.textContent = String(slot.count);
        slotEl.style.background = hexColor(slot.blockId);
      } else {
        if (labelEl) labelEl.textContent = '';
        if (countEl) countEl.textContent = '';
        slotEl.style.background = 'rgba(255,255,255,0.12)';
      }
    });

    const active = inventory.getSelectedItem();
    const activeName = active ? (BLOCK_NAMES[active.blockId] ?? '') : '';
    if (this.selectedLabel && activeName !== this.lastSelectedName) {
      this.lastSelectedName = activeName;
      this.selectedLabel.textContent = activeName;
      this.selectedLabel.style.opacity = activeName ? '1' : '0';
    }
  }

  private createStyles(): void {
    const style = document.createElement('style');
    style.textContent = `
      .crosshair { position: absolute; top: 50%; left: 50%; width: 18px; height: 18px;
        transform: translate(-50%,-50%); pointer-events: none; z-index: 10; }
      .crosshair::before, .crosshair::after { content: ''; position: absolute;
        background: rgba(255,255,255,0.92); box-shadow: 0 0 2px rgba(0,0,0,0.9); }
      .crosshair::before { left: 8px; top: 0; width: 2px; height: 18px; }
      .crosshair::after { top: 8px; left: 0; width: 18px; height: 2px; }

      .hotbar-wrap { position: absolute; bottom: 14px; left: 50%; transform: translateX(-50%);
        display: flex; flex-direction: column; align-items: center; gap: 6px; z-index: 15; }
      .selected-label { color: #fff; font-family: sans-serif; font-size: 13px; font-weight: 600;
        text-shadow: 0 1px 3px rgba(0,0,0,0.9); pointer-events: none; transition: opacity 0.2s; }
      .hotbar { display: flex; gap: 4px; padding: 5px; background: rgba(15,18,24,0.65);
        border: 1px solid rgba(255,255,255,0.18); border-radius: 8px; backdrop-filter: blur(4px); }
      .hotbar-slot { position: relative; width: 50px; height: 50px; border: 2px solid rgba(255,255,255,0.15);
        border-radius: 5px; background: rgba(255,255,255,0.12); color: #fff; font-family: sans-serif;
        display: flex; flex-direction: column; align-items: center; justify-content: center;
        text-align: center; cursor: pointer; transition: transform 0.1s, border-color 0.1s;
        text-shadow: 0 1px 2px rgba(0,0,0,0.95); user-select: none; }
      .hotbar-slot.active { border-color: #fff; transform: translateY(-2px);
        box-shadow: 0 0 0 2px rgba(255,255,255,0.35), 0 4px 10px rgba(0,0,0,0.45); }
      .slot-num { position: absolute; top: 2px; left: 4px; font-size: 9px; opacity: 0.75; }
      .slot-name { font-size: 9px; font-weight: 600; line-height: 1.1; padding: 0 2px; }
      .slot-count { position: absolute; bottom: 2px; right: 4px; font-size: 10px; font-weight: 700; }

      .craft-overlay { position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%);
        display: flex; flex-wrap: wrap; gap: 16px; padding: 18px; background: rgba(18,22,32,0.95);
        color: #fff; border: 1px solid rgba(255,255,255,0.18); border-radius: 12px; z-index: 100;
        font-family: sans-serif; max-width: 90vw; max-height: 82vh; overflow-y: auto;
        box-shadow: 0 14px 40px rgba(0,0,0,0.6); }
      .craft-panel-title { font-weight: bold; margin-bottom: 8px; font-size: 14px; color: #90caf9; }
      .craft-list { display: flex; flex-direction: column; gap: 6px; width: 340px; max-width: 80vw; }
      .craft-row { display: flex; align-items: center; gap: 8px; padding: 6px 8px;
        background: rgba(255,255,255,0.07); border-radius: 6px; }
      .craft-row[disabled] { opacity: 0.45; }
      .craft-ing-row { display: flex; align-items: center; gap: 4px; font-size: 11px; }
      .craft-swatch { width: 16px; height: 16px; border-radius: 3px; border: 1px solid #0006;
        display: inline-block; }
      .craft-arrow { margin: 0 2px; opacity: 0.75; }
      .craft-btn { margin-left: auto; padding: 5px 11px; border: none; border-radius: 5px;
        cursor: pointer; background: #4caf50; color: #fff; font-size: 11px; font-weight: 600; }
      .craft-btn:hover:not(:disabled) { background: #5cc460; }
      .craft-btn:disabled { background: #555; cursor: not-allowed; }
      .craft-inventory { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; width: 240px; }
      .craft-inv-slot { font-size: 10px; padding: 4px; border-radius: 4px; color:#fff;
        text-shadow: 0 1px 2px #000; text-align:center; min-height: 38px;
        background: rgba(255,255,255,0.06); display:flex; flex-direction:column; justify-content:center; }
      .craft-close { position: absolute; top: 8px; right: 12px; cursor: pointer; color:#fff;
        font-size: 18px; opacity: 0.8; }
      .craft-close:hover { opacity: 1; }
      .craft-footer { width: 100%; display: flex; justify-content: space-between; align-items: center;
        border-top: 1px solid rgba(255,255,255,0.12); padding-top: 10px; margin-top: 4px; font-size: 11px; color: #bbb; }
      .reset-btn { padding: 5px 10px; border: 1px solid rgba(255,100,100,0.5); border-radius: 5px;
        background: rgba(220,50,50,0.25); color: #ffaaaa; cursor: pointer; font-size: 11px; }
      .reset-btn:hover { background: rgba(220,50,50,0.45); color: #fff; }

      .play-time { position: absolute; top: 10px; right: 12px; color: #fff; font-family: monospace;
        font-size: 15px; background: rgba(0,0,0,0.38); padding: 4px 8px; border-radius: 6px;
        text-shadow: 0 1px 2px #000; pointer-events: none; z-index: 10; }
      .coord-display { position: absolute; top: 10px; left: 12px; color: #fff; font-family: monospace;
        font-size: 13px; background: rgba(0,0,0,0.38); padding: 4px 8px; border-radius: 6px;
        text-shadow: 0 1px 2px #000; pointer-events: none; z-index: 10; }
      .status-badges { position: absolute; top: 42px; left: 12px; display: flex; gap: 6px;
        pointer-events: none; z-index: 10; }
      .status-badge { background: rgba(20,30,45,0.7); color: #fff; font-family: sans-serif;
        font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 99px;
        border: 1px solid rgba(255,255,255,0.2); }
      .controls-hint { position: absolute; top: 10px; left: 50%; transform: translateX(-50%);
        color: rgba(255,255,255,0.92); font-family: sans-serif; font-size: 11px;
        background: rgba(0,0,0,0.45); padding: 5px 12px; border-radius: 99px;
        pointer-events: none; z-index: 10; white-space: nowrap; transition: opacity 0.3s; }
      .toast { position: absolute; bottom: 92px; left: 50%; transform: translateX(-50%);
        color: #fff; font-family: sans-serif; font-size: 13px; font-weight: 600;
        background: rgba(15,20,30,0.82); padding: 6px 14px; border-radius: 99px;
        border: 1px solid rgba(255,255,255,0.2); pointer-events: none; z-index: 25; }
      .fun-fact { position: absolute; bottom: 92px; left: 50%; transform: translateX(-50%);
        color: #ffff80; font-family: sans-serif; font-size: 12px; text-shadow: 0 1px 2px #000;
        background: rgba(0,0,0,0.58); padding: 5px 12px; border-radius: 8px; max-width: 80%;
        text-align: center; pointer-events: none; z-index: 10; }

      @media (max-width: 720px) {
        .controls-hint { display: none; }
        .hotbar-slot { width: 38px; height: 38px; }
        .slot-num { display: none; }
      }
    `;
    document.head.appendChild(style);
  }

  private createCrosshair(): void {
    this.crosshair = document.createElement('div');
    this.crosshair.className = 'crosshair';
    this.root.appendChild(this.crosshair);
  }

  private createHotbar(): void {
    const wrap = document.createElement('div');
    wrap.className = 'hotbar-wrap';

    this.selectedLabel = document.createElement('div');
    this.selectedLabel.className = 'selected-label';
    wrap.appendChild(this.selectedLabel);

    this.hotbar = document.createElement('div');
    this.hotbar.className = 'hotbar';
    for (let i = 0; i < 9; i++) {
      const slot = document.createElement('div');
      slot.className = 'hotbar-slot';
      const num = document.createElement('span');
      num.className = 'slot-num';
      const name = document.createElement('span');
      name.className = 'slot-name';
      const count = document.createElement('span');
      count.className = 'slot-count';
      slot.append(num, name, count);
      slot.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onSelectSlot?.(i);
      });
      this.hotbar.appendChild(slot);
    }
    wrap.appendChild(this.hotbar);
    this.root.appendChild(wrap);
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

  private createStatusBadges(): void {
    this.statusBadges = document.createElement('div');
    this.statusBadges.className = 'status-badges';
    this.root.appendChild(this.statusBadges);
  }

  private createControlsHint(): void {
    this.controlsHint = document.createElement('div');
    this.controlsHint.className = 'controls-hint';
    this.controlsHint.textContent =
      'Click to Play · WASD Move · Space Jump · E Craft · F Fly · V View · T Time · M Sound';
    this.root.appendChild(this.controlsHint);
  }

  /** Update active status badges (Fly, Sound, Underwater). */
  setStatus(opts: { flying: boolean; muted: boolean; underwater: boolean; locked: boolean }): void {
    if (this.statusBadges) {
      const badges: string[] = [];
      if (opts.flying) badges.push('<span class="status-badge">✈️ Flying</span>');
      if (opts.underwater) badges.push('<span class="status-badge">🌊 Swimming</span>');
      if (opts.muted) badges.push('<span class="status-badge">🔇 Muted</span>');
      const html = badges.join('');
      if (this.statusBadges.innerHTML !== html) {
        this.statusBadges.innerHTML = html;
      }
    }
    if (this.controlsHint) {
      this.controlsHint.style.opacity = opts.locked ? '0.35' : '0.95';
    }
  }

  /** Show a brief toast message above the hotbar. */
  showToast(message: string): void {
    if (!this.toastEl) {
      this.toastEl = document.createElement('div');
      this.toastEl.className = 'toast';
      this.root.appendChild(this.toastEl);
    }
    this.toastEl.textContent = message;
    this.toastEl.style.display = 'block';
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      if (this.toastEl) this.toastEl.style.display = 'none';
      this.toastTimer = null;
    }, 1800);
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

    // Keep pointer/click events on the overlay from bubbling to window and re-locking pointer.
    overlay.addEventListener('click', (e) => e.stopPropagation());
    overlay.addEventListener('pointerdown', (e) => e.stopPropagation());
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
    title.textContent = 'Crafting (Press E or Esc to close)';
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

    // --- Footer with World Reset ---
    const footer = document.createElement('div');
    footer.className = 'craft-footer';
    const note = document.createElement('span');
    note.textContent = 'World edits auto-save locally.';
    const resetBtn = document.createElement('button');
    resetBtn.className = 'reset-btn';
    resetBtn.textContent = 'Reset Saved World';
    resetBtn.addEventListener('click', () => {
      this.onResetWorld?.();
      this.hideCrafting();
    });
    footer.append(note, resetBtn);
    overlay.appendChild(footer);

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
