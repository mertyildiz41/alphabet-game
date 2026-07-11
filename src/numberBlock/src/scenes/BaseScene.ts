/**
 * BaseScene - Abstract base class for all game scenes
 * Handles common setup and provides a clean interface for scene management.
 */

import { GameType, SceneCallback } from '../types.js';
import { clearChildren, createEl } from '../utils/dom.js';
import { AudioManager } from '../AudioManager.js';

export abstract class BaseScene {
  protected container: HTMLElement;
  protected onNavigate: SceneCallback;
  protected audio: AudioManager;

  constructor(container: HTMLElement, onNavigate: SceneCallback) {
    this.container = container;
    this.onNavigate = onNavigate;
    this.audio = AudioManager.getInstance();
  }

  /**
   * Called when the scene is entered. Must be implemented by subclasses.
   */
  public abstract enter(data?: any): void;

  /**
   * Called when the scene is exited. Cleanup happens here.
   */
  public exit(): void {
    clearChildren(this.container);
  }

  /**
   * Creates a top bar with a back button and title
   */
  protected createTopBar(title: string): HTMLElement {
    const topBar = createEl('div', 'top-bar');

    const backButton = createEl('button', 'btn btn-back', '← Back');
    backButton.addEventListener('click', () => {
      this.audio.playClick();
      this.onNavigate(GameType.Menu);
    });

    const titleEl = createEl('h2', 'scene-title', title);

    topBar.appendChild(backButton);
    topBar.appendChild(titleEl);

    return topBar;
  }

  /**
   * Helper to clear and prepare the container
   */
  protected prepareContainer(): void {
    clearChildren(this.container);
    this.container.className = 'game-container';
  }
}
