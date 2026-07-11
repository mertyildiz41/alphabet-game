/**
 * MenuScene - The main menu where kids choose a game to play.
 * Includes a Progress History button for parents to review the child's stats.
 * Games start in unlimited mode so kids can practice as long as they want.
 */
import { SceneCallback } from '../types.js';
import { BaseScene } from './BaseScene.js';
export declare class MenuScene extends BaseScene {
    private history;
    constructor(container: HTMLElement, onNavigate: SceneCallback);
    enter(): void;
    private createParentBar;
}
