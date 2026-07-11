/**
 * DOM utility functions
 */
/**
 * Creates an HTML element with given class and optional text
 */
export declare function createEl<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string, textContent?: string): HTMLElementTagNameMap[K];
/**
 * Removes all children from an element
 */
export declare function clearChildren(el: HTMLElement): void;
/**
 * Shows a message in the message area with animation
 */
export declare function showMessage(text: string, type?: 'success' | 'encouragement' | 'hint'): void;
