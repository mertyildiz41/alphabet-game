/**
 * NumberBlockCharacter - Renders NumberBlocks characters
 * Each number (1-10) has its own color and personality
 * Optimized for mobile and desktop rendering
 */
import { BlockColor } from './types.js';
/**
 * NumberBlockCharacter class for rendering fun block characters
 * Mobile-optimized with proper scaling
 */
export declare class NumberBlockCharacter {
    private container;
    private number;
    private color;
    private scale;
    constructor(parent: HTMLElement, number: number, scale?: number);
    private render;
    private getBlockStyles;
    private createFace;
    /**
     * Adds a fun bounce animation
     */
    bounce(): void;
    /**
     * Changes the number and re-renders
     */
    setNumber(number: number): void;
    getElement(): HTMLElement;
    getNumber(): number;
    /**
     * Gets the color for this number (for creating visual representations)
     */
    static getColorForNumber(num: number): BlockColor;
    static getColorMap(): Record<number, BlockColor>;
}
/**
 * Creates a visual representation of a number using small blocks
 * For example, the number 4 would show 4 small colorful blocks
 * Optimized for mobile rendering with proper sizing
 */
export declare function createVisualBlockCount(parent: HTMLElement, count: number, options?: {
    scale?: number;
    columns?: number;
    gap?: number;
}): HTMLElement;
