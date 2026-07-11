/**
 * DOM utility functions
 */

/**
 * Creates an HTML element with given class and optional text
 */
export function createEl<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  textContent?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (textContent) el.textContent = textContent;
  return el;
}

/**
 * Removes all children from an element
 */
export function clearChildren(el: HTMLElement): void {
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
}

/**
 * Shows a message in the message area with animation
 */
export function showMessage(text: string, type: 'success' | 'encouragement' | 'hint' = 'encouragement'): void {
  const messageArea = document.getElementById('message-area');
  if (!messageArea) return;

  messageArea.textContent = text;
  messageArea.className = '';
  messageArea.classList.add(type);
  messageArea.classList.remove('hidden');

  // Auto-hide after 3 seconds
  setTimeout(() => {
    messageArea.classList.add('hidden');
  }, 3000);
}
