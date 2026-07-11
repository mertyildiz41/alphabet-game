/**
 * BaseScene - Abstract base class for all game scenes
 * Handles common setup and provides a clean interface for scene management.
 */
import { GameType } from '../types.js';
import { clearChildren, createEl } from '../utils/dom.js';
import { AudioManager } from '../AudioManager.js';
export class BaseScene {
    constructor(container, onNavigate) {
        this.container = container;
        this.onNavigate = onNavigate;
        this.audio = AudioManager.getInstance();
    }
    /**
     * Called when the scene is exited. Cleanup happens here.
     */
    exit() {
        clearChildren(this.container);
    }
    /**
     * Creates a top bar with a back button and title
     */
    createTopBar(title) {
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
    prepareContainer() {
        clearChildren(this.container);
        this.container.className = 'game-container';
    }
}
//# sourceMappingURL=BaseScene.js.map