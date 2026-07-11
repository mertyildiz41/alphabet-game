/**
 * Game - The main game controller / scene manager.
 * Holds a single container and swaps between scenes based on navigation.
 * Supports per-game configuration (unlimited mode, callbacks) via navigation data.
 * Includes mobile optimization for touch devices.
 */
import { GameType } from './types.js';
export interface StartGameData {
    unlimited: boolean;
}
/**
 * Mobile detection utilities
 */
export declare function isMobileDevice(): boolean;
export declare function isTouchDevice(): boolean;
export declare class Game {
    private container;
    private currentScene;
    private scenes;
    private isMobile;
    constructor(container: HTMLElement);
    /**
     * Navigation callback passed to scenes.
     * data may include { unlimited: boolean } when starting a game.
     */
    private navigate;
    /**
     * Shows the given scene, exiting the previous one first.
     */
    show(sceneType: GameType, data?: any): void;
    /**
     * Starts the game at the main menu.
     */
    start(): void;
    /**
     * Returns whether the game is running on a mobile device
     */
    getIsMobile(): boolean;
}
