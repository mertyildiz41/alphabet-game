// Keyboard, mouse, and touch input. On touch devices a virtual joystick
// (movement), drag-on-canvas look, and on-screen action buttons drive the
// same `state`/`lookDelta`/edge-`wasPressed` interface the game loop reads.

export interface InputState {
  forward: number;
  backward: number;
  left: number;
  right: number;
  jump: number;   // held
  crouch: number; // held (down in fly / sprint + lower in walk)
  sprint: boolean;
}

// One-time injected CSS for the touch overlay.
let touchStylesInstalled = false;

export class InputManager {
  public state: InputState = {
    forward: 0,
    backward: 0,
    left: 0,
    right: 0,
    jump: 0,
    crouch: 0,
    sprint: false,
  };

  public lookDelta = { x: 0, y: 0 };
  public onPlace: (() => void) | null = null;
  public onBreak: (() => void) | null = null;
  public onInventory: (() => void) | null = null;
  public onSlotChange: ((index: number) => void) | null = null;
  public onToggleFunFacts: (() => void) | null = null;

  private keys: Map<string, boolean> = new Map();
  private pressedThisFrame: Set<string> = new Set();
  private _currentSlot = 0;

  // --- Touch state ---
  private touchEnabled: boolean;
  private lookTouchId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private lookEnabled = true;
  private joyTouchId: number | null = null;
  private joyCenter = { x: 0, y: 0 };
  private joyRadius = 1;
  private joyThumbEl: HTMLElement | null = null;
  private touchLayer: HTMLElement | null = null;

  constructor() {
    this.touchEnabled =
      typeof window !== 'undefined' &&
      (('ontouchstart' in window) || (navigator.maxTouchPoints ?? 0) > 0);
    this.bindEvents();
  }

  /** True if `code` was pressed down at some point since the last frame flush. */
  wasPressed(code: string): boolean {
    return this.pressedThisFrame.has(code);
  }

  private updateState(): void {
    this.state.forward = this.keys.get('w') || this.keys.get('arrowup') ? 1 : 0;
    this.state.backward = this.keys.get('s') || this.keys.get('arrowdown') ? 1 : 0;
    this.state.left = this.keys.get('a') || this.keys.get('arrowleft') ? 1 : 0;
    this.state.right = this.keys.get('d') || this.keys.get('arrowright') ? 1 : 0;
    this.state.jump = this.keys.get(' ') ? 1 : 0;
    this.state.crouch = this.keys.get('shift') ? 1 : 0;
    // Sprint while holding Ctrl in walk mode (Shift is reserved for crouch/descend).
    this.state.sprint = this.keys.get('control') ? true : false;
  }

  private bindEvents(): void {
    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase().replace('arrow', '');
      const code = e.code.toLowerCase();

      if (key === ' ') e.preventDefault();
      if (code === 'controlleft' || code === 'controlright') e.preventDefault();

      // Edge event: record once per press.
      if (!this.keys.get(key)) this.pressedThisFrame.add(code);
      this.keys.set(key, true);
      this.keys.set(code, true);
      this.updateState();

      if (key === 'e') this.onInventory?.();
      if (e.key >= '1' && e.key <= '9') {
        this._currentSlot = parseInt(e.key) - 1;
        this.onSlotChange?.(this._currentSlot);
      }
    });

    window.addEventListener('keyup', (e) => {
      const key = e.key.toLowerCase().replace('arrow', '');
      const code = e.code.toLowerCase();
      this.keys.set(key, false);
      this.keys.set(code, false);
      this.updateState();
    });

    window.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== document.body) return;
      if (e.button === 0) this.onBreak?.();
      if (e.button === 2) this.onPlace?.();
    });

    window.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement === document.body) {
        this.lookDelta.x += e.movementX;
        this.lookDelta.y += e.movementY;
      }
    });

    window.addEventListener('wheel', (e) => {
      const delta = Math.sign(e.deltaY);
      if (delta > 0) this._currentSlot = (this._currentSlot + 1) % 9;
      else this._currentSlot = (this._currentSlot + 8) % 9;
      this.onSlotChange?.(this._currentSlot);
    });
  }

  // ----------------------------------------------------------------------
  // Touch (mobile) controls. Built only on touch-capable devices; desktop
  // paths above are unaffected.
  // ----------------------------------------------------------------------

  /** Build the on-screen joystick/buttons and attach look handling. */
  setupTouch(container: HTMLElement, canvas: HTMLElement): void {
    if (!this.touchEnabled) return;
    canvas.style.touchAction = 'none';
    this.installTouchStyles();
    this.buildTouchUI(container);
    this.bindTouchEvents(canvas);
  }

  /** Allow/disable look dragging (e.g. disabled while the crafting menu is open). */
  setLookEnabled(enabled: boolean): void {
    this.lookEnabled = enabled;
    if (!enabled) this.lookTouchId = null;
  }

  /** Show/hide the on-screen touch controls (e.g. hide while a menu is open). */
  setControlsVisible(visible: boolean): void {
    if (this.touchLayer) this.touchLayer.style.display = visible ? 'block' : 'none';
  }

  /** Used by the hotbar UI to keep wheel/keyboard in sync after a tap. */
  setCurrentSlot(index: number): void {
    this._currentSlot = index;
  }

  private isControl(target: EventTarget | null): boolean {
    return target instanceof HTMLElement && target.dataset.touchControl === '1';
  }

  private installTouchStyles(): void {
    if (touchStylesInstalled) return;
    touchStylesInstalled = true;
    const style = document.createElement('style');
    style.textContent = `
      .touch-joystick { position: absolute; left: 24px; bottom: 96px; width: 128px; height: 128px;
        border-radius: 50%; background: rgba(255,255,255,0.08); border: 2px solid rgba(255,255,255,0.25);
        touch-action: none; user-select: none; z-index: 20; }
      .touch-joy-thumb { position: absolute; left: 50%; top: 50%; width: 54px; height: 54px;
        margin: -27px 0 0 -27px; border-radius: 50%; background: rgba(255,255,255,0.45);
        box-shadow: 0 1px 3px rgba(0,0,0,0.4); }
      .touch-joy-thumb.active { background: rgba(255,255,255,0.65); }
      .touch-btn { position: absolute; border-radius: 50%; background: rgba(255,255,255,0.15);
        border: 2px solid rgba(255,255,255,0.3); color: #fff; font-size: 12px; font-family: sans-serif;
        display: flex; align-items: center; justify-content: center; text-align: center;
        touch-action: none; user-select: none; -webkit-user-select: none; z-index: 20;
        box-shadow: 0 1px 3px rgba(0,0,0,0.3); }
      .touch-btn.pressed, .touch-btn.toggled { background: rgba(76,175,80,0.55); }
    `;
    document.head.appendChild(style);
  }

  private makeButton(
    label: string,
    right: number,
    bottom: number,
    size: number,
  ): HTMLElement {
    const btn = document.createElement('div');
    btn.className = 'touch-btn';
    btn.textContent = label;
    btn.style.width = `${size}px`;
    btn.style.height = `${size}px`;
    btn.style.right = `${right}px`;
    btn.style.bottom = `${bottom}px`;
    btn.dataset.touchControl = '1';
    return btn;
  }

  private buildTouchUI(container: HTMLElement): void {
    // All on-screen controls live in a single layer so we can hide/show them.
    const layer = document.createElement('div');
    layer.style.position = 'absolute';
    layer.style.inset = '0';
    layer.style.pointerEvents = 'none';
    layer.dataset.touchControl = '1';
    container.appendChild(layer);
    this.touchLayer = layer;

    // Joystick (bottom-left).
    const base = document.createElement('div');
    base.className = 'touch-joystick';
    base.dataset.touchControl = '1';
    base.style.pointerEvents = 'auto';
    const thumb = document.createElement('div');
    thumb.className = 'touch-joy-thumb';
    base.appendChild(thumb);
    layer.appendChild(base);
    this.joyThumbEl = thumb;

    // Action buttons - non-overlapping layout:
    // Left cluster (actions): Break / Place / Craft
    // Right column (movement): Jump (top) / Run (middle) / Down (bottom)
    const breakBtn = this.makeButton('Break', 176, 92, 60);
    const placeBtn = this.makeButton('Place', 104, 92, 60);
    const craftBtn = this.makeButton('Craft', 104, 164, 52);

    const jumpBtn = this.makeButton('Jump', 20, 184, 68);
    const runBtn = this.makeButton('Run', 24, 112, 58);
    const downBtn = this.makeButton('Down', 24, 44, 56);

    for (const btn of [breakBtn, placeBtn, craftBtn, jumpBtn, downBtn, runBtn]) {
      btn.style.pointerEvents = 'auto';
      layer.appendChild(btn);
    }

    // Wire buttons.
    tap(breakBtn, () => this.onBreak?.());
    tap(placeBtn, () => this.onPlace?.());
    tap(craftBtn, () => this.onInventory?.());

    // Jump: held state (fly-up) + edge (walk jump).
    hold(jumpBtn,
      () => { this.state.jump = 1; this.pressedThisFrame.add('space'); this.keys.set(' ', true); },
      () => { this.state.jump = 0; this.keys.set(' ', false); },
    );

    // Down: held crouch (fly-down).
    hold(downBtn,
      () => { this.state.crouch = 1; this.keys.set('shift', true); },
      () => { this.state.crouch = 0; this.keys.set('shift', false); },
    );

    // Run (sprint) toggle.
    toggle(runBtn, () => {
      this.state.sprint = !this.state.sprint;
      runBtn.classList.toggle('toggled', this.state.sprint);
    });

    // Joystick drag.
    const joystick = base;
    joystick.addEventListener('touchstart', (e) => {
      e.preventDefault();
      if (this.joyTouchId !== null) return;
      const t = e.changedTouches[0];
      this.joyTouchId = t.identifier;
      const rect = joystick.getBoundingClientRect();
      this.joyCenter.x = rect.left + rect.width / 2;
      this.joyCenter.y = rect.top + rect.height / 2;
      this.joyRadius = rect.width / 2;
      this.joyThumbEl?.classList.add('active');
      this.applyJoy(t.clientX, t.clientY);
    }, { passive: false });

    joystick.addEventListener('touchmove', (e) => {
      e.preventDefault();
      const t = this.findTouch(e, this.joyTouchId);
      if (t) this.applyJoy(t.clientX, t.clientY);
    }, { passive: false });

    const endJoy = (e: TouchEvent) => {
      if (this.joyTouchId === null) return;
      if (!this.findTouch(e, this.joyTouchId)) return; // still held
      this.joyTouchId = null;
      this.resetMovement();
      if (this.joyThumbEl) {
        this.joyThumbEl.style.transform = 'translate(0px, 0px)';
        this.joyThumbEl.classList.remove('active');
      }
    };
    joystick.addEventListener('touchend', endJoy);
    joystick.addEventListener('touchcancel', endJoy);
  }

  private findTouch(e: TouchEvent, id: number | null): Touch | null {
    if (id === null) return null;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === id) return t;
    }
    return null;
  }

  /** Move state from a joystick offset (normalized -1..1 per axis). */
  private applyJoy(clientX: number, clientY: number): void {
    let dx = clientX - this.joyCenter.x;
    let dy = clientY - this.joyCenter.y;
    const dist = Math.hypot(dx, dy);
    const r = this.joyRadius || 1;
    if (dist > r) {
      dx = (dx / dist) * r;
      dy = (dy / dist) * r;
    }
    // Move the thumb visually.
    if (this.joyThumbEl) {
      this.joyThumbEl.style.transform = `translate(${dx}px, ${dy}px)`;
    }
    // Normalize to [-1, 1] with a small dead zone so resting fingers stop.
    const nx = dx / r;
    const ny = dy / r;
    const mag = Math.hypot(nx, ny);
    if (mag < 0.18) {
      this.state.forward = 0;
      this.state.backward = 0;
      this.state.left = 0;
      this.state.right = 0;
      return;
    }
    // Up on screen (negative y) = forward.
    this.state.forward = ny < 0 ? -ny : 0;
    this.state.backward = ny > 0 ? ny : 0;
    this.state.right = nx > 0 ? nx : 0;
    this.state.left = nx < 0 ? -nx : 0;
  }

  private resetMovement(): void {
    this.state.forward = 0;
    this.state.backward = 0;
    this.state.left = 0;
    this.state.right = 0;
  }

  private bindTouchEvents(canvas: HTMLElement): void {
    // Look = drag on the canvas. Control elements sit above the canvas and
    // capture their own touches, so only "empty" touches reach here.
    const startLook = (e: TouchEvent) => {
      if (!this.lookEnabled || this.lookTouchId !== null) return;
      // Ignore touches that began on a control (safety — they shouldn't reach
      // the canvas, but guard anyway).
      if (this.isControl(e.target)) return;
      const t = e.changedTouches[0];
      this.lookTouchId = t.identifier;
      this.lookLast.x = t.clientX;
      this.lookLast.y = t.clientY;
    };

    const moveLook = (e: TouchEvent) => {
      const t = this.findTouch(e, this.lookTouchId);
      if (!t || !this.lookEnabled) return;
      e.preventDefault();
      const s = 1.6; // touch look sensitivity relative to mouse
      this.lookDelta.x += (t.clientX - this.lookLast.x) * s;
      this.lookDelta.y += (t.clientY - this.lookLast.y) * s;
      this.lookLast.x = t.clientX;
      this.lookLast.y = t.clientY;
    };

    const endLook = (e: TouchEvent) => {
      if (this.lookTouchId === null) return;
      if (this.findTouch(e, this.lookTouchId)) {
        this.lookTouchId = null;
      }
    };

    canvas.addEventListener('touchstart', startLook, { passive: true });
    canvas.addEventListener('touchmove', moveLook, { passive: false });
    canvas.addEventListener('touchend', endLook);
    canvas.addEventListener('touchcancel', endLook);
  }

  /** Consume accumulated look delta and clear per-frame key edges. */
  poll(): { dx: number; dy: number } {
    const result = { dx: this.lookDelta.x, dy: this.lookDelta.y };
    this.lookDelta.x = 0;
    this.lookDelta.y = 0;
    return result;
  }

  /** Call at end of each frame to reset edge events. */
  endFrame(): void {
    this.pressedThisFrame.clear();
  }
}

// --- Touch button helpers (tap = momentary, hold = pressed while down,
// toggle = each tap flips state and calls once). ---

function markPressed(el: HTMLElement): void {
  el.classList.add('pressed');
}
function markReleased(el: HTMLElement): void {
  el.classList.remove('pressed');
}

function tap(el: HTMLElement, fn: () => void): void {
  let touched = false;
  el.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    touched = true;
    markPressed(el);
    fn();
  }, { passive: false });
  el.addEventListener('touchend', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (touched) markReleased(el);
    touched = false;
  });
  el.addEventListener('touchcancel', () => {
    if (touched) markReleased(el);
    touched = false;
  });
}

function hold(el: HTMLElement, onStart: () => void, onEnd: () => void): void {
  let touched = false;
  el.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    touched = true;
    markPressed(el);
    onStart();
  }, { passive: false });
  const end = (e: TouchEvent) => {
    if (!touched) return;
    e.stopPropagation();
    markReleased(el);
    touched = false;
    onEnd();
  };
  el.addEventListener('touchend', end);
  el.addEventListener('touchcancel', end);
}

function toggle(el: HTMLElement, fn: () => void): void {
  let touched = false;
  el.addEventListener('touchstart', (e) => {
    e.preventDefault();
    e.stopPropagation();
    touched = true;
    markPressed(el);
  }, { passive: false });
  el.addEventListener('touchend', (e) => {
    e.stopPropagation();
    if (touched) {
      el.classList.toggle('toggled');
      fn();
    }
    markReleased(el);
    touched = false;
  });
  el.addEventListener('touchcancel', () => {
    if (touched) markReleased(el);
    touched = false;
  });
}
