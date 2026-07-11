/**
 * Game - The main game controller / scene manager.
 * Holds a single container and swaps between scenes based on navigation.
 * Supports per-game configuration (unlimited mode, callbacks) via navigation data.
 * Includes mobile optimization for touch devices.
 */

import { GameType } from './types.js';
import { BaseScene } from './scenes/BaseScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { CountingScene } from './scenes/CountingScene.js';
import { AdditionScene } from './scenes/AdditionScene.js';
import { SubtractionScene } from './scenes/SubtractionScene.js';
import { QuizScene } from './scenes/QuizScene.js';
import { HistoryScene } from './scenes/HistoryScene.js';

export interface StartGameData {
  unlimited: boolean;
}

/**
 * Mobile detection utilities
 */
export function isMobileDevice(): boolean {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
}

export function isTouchDevice(): boolean {
  return 'ontouchstart' in window || navigator.maxTouchPoints > 0;
}

export class Game {
  private container: HTMLElement;
  private currentScene: BaseScene | null = null;
  private scenes: Map<GameType, () => BaseScene>;
  private isMobile: boolean;

  constructor(container: HTMLElement) {
    this.container = container;
    this.isMobile = isMobileDevice();

    // Apply mobile-specific container classes
    if (this.isMobile) {
      this.container.classList.add('mobile-container');
    }

    // Scene factory functions - created lazily so each play starts fresh
    this.scenes = new Map<GameType, () => BaseScene>([
      [GameType.Menu, () => new MenuScene(this.container, this.navigate)],
      [GameType.Counting, () => new CountingScene(this.container, this.navigate)],
      [GameType.Addition, () => new AdditionScene(this.container, this.navigate)],
      [GameType.Subtraction, () => new SubtractionScene(this.container, this.navigate)],
      [GameType.Quiz, () => new QuizScene(this.container, this.navigate)],
      [GameType.History, () => new HistoryScene(this.container, this.navigate)],
    ]);
  }

  /**
   * Navigation callback passed to scenes.
   * data may include { unlimited: boolean } when starting a game.
   */
  private navigate = (sceneType: GameType, data?: any): void => {
    this.show(sceneType, data);
  };

  /**
   * Shows the given scene, exiting the previous one first.
   */
  public show(sceneType: GameType, data?: any): void {
    if (this.currentScene) {
      this.currentScene.exit();
    }
    const factory = this.scenes.get(sceneType);
    if (!factory) {
      console.error(`Unknown scene: ${sceneType}`);
      return;
    }
    this.currentScene = factory();
    this.currentScene.enter(data);
  }

  /**
   * Starts the game at the main menu.
   */
  public start(): void {
    this.show(GameType.Menu);
  }

  /**
   * Returns whether the game is running on a mobile device
   */
  public getIsMobile(): boolean {
    return this.isMobile;
  }
}