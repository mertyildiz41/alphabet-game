/**
 * DOM utility functions
 */
/**
 * Creates an HTML element with given class and optional text
 */
export function createEl(tag, className, textContent) {
    const el = document.createElement(tag);
    if (className)
        el.className = className;
    if (textContent)
        el.textContent = textContent;
    return el;
}
/**
 * Removes all children from an element
 */
export function clearChildren(el) {
    while (el.firstChild) {
        el.removeChild(el.firstChild);
    }
}
/**
 * Shows a message in the message area with animation
 */
export function showMessage(text, type = 'encouragement') {
    const messageArea = document.getElementById('message-area');
    if (!messageArea)
        return;
    messageArea.textContent = text;
    messageArea.className = '';
    messageArea.classList.add(type);
    messageArea.classList.remove('hidden');
    // Auto-hide after 3 seconds
    setTimeout(() => {
        messageArea.classList.add('hidden');
    }, 3000);
}
//# sourceMappingURL=dom.js.map