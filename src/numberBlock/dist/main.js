/**
 * Main entry point for the NumberBlocks math game.
 * Creates the game container and starts the game.
 * Includes mobile optimization for touch devices.
 */
import { Game } from './Game.js';
/**
 * Handles mobile-specific optimizations
 */
function setupMobileSupport() {
    // Ensure viewport is set correctly for mobile
    const viewport = document.querySelector('meta[name="viewport"]');
    if (viewport) {
        viewport.setAttribute('content', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no');
    }
    // Handle orientation changes
    const handleOrientationChange = () => {
        // Re-render to adjust for new dimensions
        setTimeout(() => {
            const gameContainer = document.querySelector('#app');
            if (gameContainer) {
                // Force a reflow to help with layout recalculations
                gameContainer.style.display = 'none';
                gameContainer.offsetHeight; // Trigger reflow
                gameContainer.style.display = '';
            }
        }, 100);
    };
    window.addEventListener('orientationchange', handleOrientationChange);
    window.addEventListener('resize', handleOrientationChange);
    // Prevent default touch behavior for better scrolling control
    document.body.style.touchAction = 'manipulation';
    // Add touch feedback for buttons
    document.addEventListener('touchstart', (e) => {
        const target = e.target;
        if (target.closest('.btn')) {
            target.classList.add('touch-active');
        }
    }, { passive: true });
    document.addEventListener('touchend', (e) => {
        const target = e.target;
        if (target.closest('.btn')) {
            target.classList.remove('touch-active');
        }
    }, { passive: true });
}
function bootstrap() {
    const container = document.getElementById('game-container');
    if (!container) {
        console.error('Game container not found!');
        return;
    }
    // Setup mobile optimizations
    setupMobileSupport();
    const game = new Game(container);
    game.start();
}
// Start the game once the DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
}
else {
    bootstrap();
}
//# sourceMappingURL=main.js.map