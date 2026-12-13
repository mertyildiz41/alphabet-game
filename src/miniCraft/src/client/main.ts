// Client entry point.

import { Game } from './game.js';

const uiContainer = document.getElementById('ui');
if (!uiContainer) {
  throw new Error('UI container not found');
}

const canvasContainer = document.body;

// Create and start game
const game = new Game(canvasContainer);

// Pointer lock for FPS controls — only request it for mouse/pen input.
// Touch devices drive look via the on-screen overlay (see InputManager),
// so a tap on a touch control must never trigger pointer lock (it would
// both fail and capture subsequent taps).
window.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse' || document.pointerLockElement === document.body) return;
  const target = e.target as HTMLElement | null;
  if (target && target.closest('.craft-overlay, .hotbar, .hud-interactive')) return;
  try {
    const result = document.body.requestPointerLock() as unknown as Promise<void> | undefined;
    if (result && typeof result.catch === 'function') result.catch(() => { /* lock refused */ });
  } catch {
    /* pointer lock unavailable */
  }
});

// Optional: connect to multiplayer server
// const wsUrl = `ws://${window.location.hostname}:8080`;
// game.connect(wsUrl);

// Register the service worker for offline PWA support (production only —
// in dev, caching Vite's transformed modules would break HMR). The SW lives
// at the app root (public/sw.js → served at ./sw.js) and scopes to ./ .
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const swUrl = new URL('./sw.js', import.meta.url).href;
  navigator.serviceWorker.register(swUrl, { scope: './' }).catch((err) => {
    console.warn('Service worker registration failed:', err);
  });
}

game.start();
