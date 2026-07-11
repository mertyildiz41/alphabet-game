/**
 * NumberBlockCharacter - Renders NumberBlocks characters
 * Each number (1-10) has its own color and personality
 * Optimized for mobile and desktop rendering
 */

import { Position, BlockColor } from './types.js';

// Color definitions for each NumberBlock character
const BLOCK_COLORS: Record<number, BlockColor> = {
  1: { main: '#E74C3C', dark: '#C0392B', light: '#F39C9C' },   // Red
  2: { main: '#F39C12', dark: '#D68910', light: '#FAD7A0' },   // Orange
  3: { main: '#F1C40F', dark: '#D4AC0D', light: '#F9E79F' },   // Yellow
  4: { main: '#2ECC71', dark: '#27AE60', light: '#A9DFBF' },   // Green
  5: { main: '#3498DB', dark: '#2980B9', light: '#AED6F1' },   // Blue
  6: { main: '#9B59B6', dark: '#8E44AD', light: '#D7BDE2' },   // Purple
  7: { main: '#E91E63', dark: '#C2185B', light: '#F8BBD0' },   // Pink
  8: { main: '#00BCD4', dark: '#0097A7', light: '#B2EBF2' },   // Cyan
  9: { main: '#8BC34A', dark: '#689F38', light: '#DCEDC8' },   // Light Green
  10: { main: '#FF5722', dark: '#E64A19', light: '#FFCCBC' }, // Deep Orange
};

/**
 * NumberBlockCharacter class for rendering fun block characters
 * Mobile-optimized with proper scaling
 */
export class NumberBlockCharacter {
  private container: HTMLElement;
  private number: number;
  private color: BlockColor;
  private scale: number;

  constructor(parent: HTMLElement, number: number, scale: number = 1) {
    this.number = number;
    this.color = BLOCK_COLORS[number] || BLOCK_COLORS[1];
    // Ensure scale is at least 0.5 for mobile readability
    this.scale = Math.max(0.5, scale);
    this.container = document.createElement('div');
    this.container.className = 'number-block-character';
    this.container.style.transform = `scale(${this.scale})`;
    parent.appendChild(this.container);
    this.render();
  }

  private render(): void {
    this.container.innerHTML = ''; // Clear existing
    this.container.style.cssText = this.getBlockStyles();

    // Add the number text
    const text = document.createElement('span');
    text.textContent = this.number.toString();
    text.style.cssText = `
      font-size: ${Math.max(20, 40 * this.scale)}px;
      font-weight: bold;
      color: white;
      text-shadow: 2px 2px 4px rgba(0,0,0,0.3);
      pointer-events: none;
      position: relative;
      z-index: 2;
    `;

    // Add a face (cute eyes and smile)
    const face = this.createFace();

    this.container.appendChild(text);
    this.container.appendChild(face);
  }

  private getBlockStyles(): string {
    const size = Math.max(60, 80 * this.scale);
    const borderRadius = Math.max(10, 16 * this.scale);
    const borderWidth = Math.max(2, 4 * this.scale);
    const shadowSize = Math.max(3, 6 * this.scale);
    const insetShadow = Math.max(2, 4 * this.scale);

    return `
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      width: ${size}px;
      height: ${size}px;
      background-color: ${this.color.main};
      border-radius: ${borderRadius}px;
      border: ${borderWidth}px solid ${this.color.dark};
      box-shadow: 0 ${shadowSize}px ${shadowSize * 2}px rgba(0,0,0,0.2),
                  inset 0 ${-insetShadow}px ${insetShadow * 2}px rgba(0,0,0,0.1);
      position: relative;
      cursor: pointer;
      transition: transform 0.3s ease, box-shadow 0.3s ease;
      flex-shrink: 0;
    `;
  }

  private createFace(): HTMLElement {
    const faceContainer = document.createElement('div');
    faceContainer.style.cssText = `
      display: flex;
      gap: ${Math.max(4, 8 * this.scale)}px;
      align-items: center;
      margin-top: ${Math.max(2, 4 * this.scale)}px;
    `;

    const eyeStyle = (isLeft: boolean) => `
      width: ${Math.max(5, 8 * this.scale)}px;
      height: ${Math.max(5, 8 * this.scale)}px;
      background-color: white;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: inset ${isLeft ? '-2px' : '2px'} 2px 2px rgba(0,0,0,0.2);
      position: relative;
    `;

    ['left', 'right'].forEach((eye, index) => {
      const eyeEl = document.createElement('div');
      eyeEl.style.cssText = eyeStyle(index === 0);

      // Pupil
      const pupil = document.createElement('div');
      pupil.style.cssText = `
        width: ${Math.max(3, 4 * this.scale)}px;
        height: ${Math.max(3, 4 * this.scale)}px;
        background-color: #333;
        border-radius: 50%;
      `;
      eyeEl.appendChild(pupil);
      faceContainer.appendChild(eyeEl);
    });

    return faceContainer;
  }

  /**
   * Adds a fun bounce animation
   */
  public bounce(): void {
    this.container.style.animation = 'bounce 0.5s ease';
    setTimeout(() => {
      this.container.style.animation = '';
    }, 500);
  }

  /**
   * Changes the number and re-renders
   */
  public setNumber(number: number): void {
    this.number = number;
    this.color = BLOCK_COLORS[number] || BLOCK_COLORS[1];
    this.render();
  }

  public getElement(): HTMLElement {
    return this.container;
  }

  public getNumber(): number {
    return this.number;
  }

  /**
   * Gets the color for this number (for creating visual representations)
   */
  public static getColorForNumber(num: number): BlockColor {
    return BLOCK_COLORS[num] || BLOCK_COLORS[1];
  }

  public static getColorMap(): Record<number, BlockColor> {
    return { ...BLOCK_COLORS };
  }
}

/**
 * Creates a visual representation of a number using small blocks
 * For example, the number 4 would show 4 small colorful blocks
 * Optimized for mobile rendering with proper sizing
 */
export function createVisualBlockCount(
  parent: HTMLElement,
  count: number,
  options: { scale?: number; columns?: number; gap?: number } = {}
): HTMLElement {
  const { scale = 0.6, columns = 5, gap = 8 } = options;
  const container = document.createElement('div');
  container.className = 'visual-block-count';
  container.style.display = 'flex';
  container.style.flexWrap = 'wrap';
  container.style.flexDirection = 'column';
  container.style.alignItems = 'center';
  container.style.gap = `${Math.max(6, gap)}px`;
  container.style.justifyContent = 'center';

  let row: HTMLElement | null = null;

  for (let i = 0; i < count; i++) {
    // Start a new row at the beginning of each row boundary.
    if (i % columns === 0) {
      row = document.createElement('div');
      row.style.display = 'flex';
      row.style.gap = `${Math.max(6, gap)}px`;
      row.style.justifyContent = 'center';
      container.appendChild(row);
    }

    const blockSize = Math.max(20, 30 * scale);
    const borderRadius = Math.max(4, 6 * scale);
    const borderWidth = Math.max(1, 2 * scale);
    const blockGap = Math.max(6, gap);

    const block = document.createElement('div');
    const color = NumberBlockCharacter.getColorForNumber((i % 10) + 1);
    block.style.cssText = `
      width: ${blockSize}px;
      height: ${blockSize}px;
      background-color: ${color.main};
      border-radius: ${borderRadius}px;
      border: ${borderWidth}px solid ${color.dark};
      display: inline-block;
      min-width: ${blockSize}px;
      min-height: ${blockSize}px;
    `;
    row!.appendChild(block);
  }

  parent.appendChild(container);
  return container;
}
