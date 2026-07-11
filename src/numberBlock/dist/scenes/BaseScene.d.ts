/**
 * BaseScene - Abstract base class for all game scenes
 * Handles common setup and provides a clean interface for scene management.
 */
import { SceneCallback } from '../types.js';
import { AudioManager } from '../AudioManager.js';
export declare abstract class BaseScene {
    protected container: HTMLElement;
    protected onNavigate: SceneCallback;
    protected audio: AudioManager;
    constructor(container: HTMLElement, onNavigate: SceneCallback);
    /**
     * Called when the scene is entered. Must be implemented by subclasses.
     */
    abstract enter(data?: any): void;
    /**
     * Called when the scene is exited. Cleanup happens here.
     */
    exit(): void;
    /**
     * Creates a top bar with a back button and title
     */
    protected createTopBar(title: string): HTMLElement;
    /**
     * Helper to clear and prepare the container
     */
    protected prepareContainer(): void;
}
