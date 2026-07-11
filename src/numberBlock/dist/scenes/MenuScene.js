/**
 * MenuScene - The main menu where kids choose a game to play.
 * Includes a Progress History button for parents to review the child's stats.
 * Games start in unlimited mode so kids can practice as long as they want.
 */
import { GameType } from '../types.js';
import { BaseScene } from './BaseScene.js';
import { NumberBlockCharacter } from '../NumberBlockCharacter.js';
import { createEl } from '../utils/dom.js';
import { HistoryManager } from '../HistoryManager.js';
const MENU_BUTTONS = [
    {
        type: GameType.Counting,
        emoji: '🔢',
        label: 'Counting',
        description: 'Count the blocks!',
        color: '#E74C3C',
    },
    {
        type: GameType.Addition,
        emoji: '➕',
        label: 'Adding',
        description: 'Put blocks together!',
        color: '#2ECC71',
    },
    {
        type: GameType.Subtraction,
        emoji: '➖',
        label: 'Taking Away',
        description: 'Remove some blocks!',
        color: '#F39C12',
    },
    {
        type: GameType.Quiz,
        emoji: '🎯',
        label: 'Mixed Quiz',
        description: 'Try all kinds of questions!',
        color: '#9B59B6',
    },
];
export class MenuScene extends BaseScene {
    constructor(container, onNavigate) {
        super(container, onNavigate);
        this.history = HistoryManager.getInstance();
    }
    enter() {
        this.prepareContainer();
        this.audio.playPop();
        // Parent bar at top: Progress History + sound toggle
        const parentBar = this.createParentBar();
        this.container.appendChild(parentBar);
        // Header with title and dancing characters
        const header = createEl('div', 'menu-header');
        const title = createEl('h1', 'menu-title', 'NumberBlocks');
        const subtitle = createEl('p', 'menu-subtitle', 'Let us learn math together! 🎈');
        const charactersRow = createEl('div', 'menu-characters');
        for (let i = 1; i <= 5; i++) {
            const characterWrap = createEl('div');
            const character = new NumberBlockCharacter(characterWrap, i, 0.8);
            setTimeout(() => character.bounce(), (i - 1) * 120);
            charactersRow.appendChild(characterWrap);
        }
        header.appendChild(title);
        header.appendChild(subtitle);
        header.appendChild(charactersRow);
        this.container.appendChild(header);
        // Menu buttons - all start in unlimited mode
        const menu = createEl('div', 'menu-buttons');
        MENU_BUTTONS.forEach((btn) => {
            const card = createEl('button', 'menu-button');
            card.style.setProperty('--btn-color', btn.color);
            const emoji = createEl('span', 'menu-button-emoji', btn.emoji);
            const label = createEl('span', 'menu-button-label', btn.label);
            const description = createEl('span', 'menu-button-desc', btn.description);
            const unlimitedTag = createEl('span', 'menu-button-tag', '♾️ Unlimited');
            card.appendChild(emoji);
            card.appendChild(label);
            card.appendChild(description);
            card.appendChild(unlimitedTag);
            card.addEventListener('click', () => {
                this.audio.playClick();
                this.onNavigate(btn.type, { unlimited: true });
            });
            menu.appendChild(card);
        });
        this.container.appendChild(menu);
        // Footer note
        const footer = createEl('p', 'menu-footer', 'Tap a game to start! You can stop anytime and see your rank. ⭐');
        this.container.appendChild(footer);
    }
    createParentBar() {
        const bar = createEl('div', 'menu-parent-bar');
        // Progress History button - for parents
        const historyBtn = createEl('button', 'btn btn-history', '📊 Progress History');
        const summary = this.history.getSummary();
        if (summary.totalGames > 0) {
            historyBtn.textContent = `📊 Progress (${summary.totalGames})`;
        }
        historyBtn.addEventListener('click', () => {
            this.audio.playClick();
            this.onNavigate(GameType.History);
        });
        // Sound toggle
        const muteBtn = createEl('button', 'btn btn-mute', this.audio.isMuted() ? '🔇 Sound Off' : '🔊 Sound On');
        muteBtn.addEventListener('click', () => {
            this.audio.setMuted(!this.audio.isMuted());
            muteBtn.textContent = this.audio.isMuted() ? '🔇 Sound Off' : '🔊 Sound On';
            if (!this.audio.isMuted())
                this.audio.playClick();
        });
        bar.appendChild(historyBtn);
        bar.appendChild(muteBtn);
        return bar;
    }
}
//# sourceMappingURL=MenuScene.js.map