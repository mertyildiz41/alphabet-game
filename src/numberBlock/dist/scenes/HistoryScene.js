/**
 * HistoryScene - Parent view showing the child's progress over time.
 * Shows overall stats, totals (answered, correct, wrong), rank, and recent sessions.
 */
import { GameType } from '../types.js';
import { BaseScene } from './BaseScene.js';
import { HistoryManager } from '../HistoryManager.js';
import { createEl } from '../utils/dom.js';
const GAME_TYPE_LABELS = {
    [GameType.Counting]: 'Counting',
    [GameType.Addition]: 'Adding',
    [GameType.Subtraction]: 'Taking Away',
    [GameType.Quiz]: 'Mixed Quiz',
};
export class HistoryScene extends BaseScene {
    constructor(container, onNavigate) {
        super(container, onNavigate);
        this.history = HistoryManager.getInstance();
    }
    enter() {
        this.prepareContainer();
        this.audio.playPop();
        this.container.appendChild(this.createTopBar('📊 Progress History'));
        const summary = this.history.getSummary();
        const recent = this.history.getRecent(20);
        // No history state
        if (summary.totalGames === 0) {
            const empty = createEl('div', 'history-empty');
            empty.innerHTML = `
        <div style="font-size:80px;margin-bottom:16px;">📭</div>
        <h2 style="color:#2c3e50;margin-bottom:8px;">No games played yet!</h2>
        <p style="color:#7f8c8d;font-size:20px;">Play a game and the progress will show up here.</p>
      `;
            const playBtn = createEl('button', 'btn btn-primary', '🎮 Play a Game');
            playBtn.addEventListener('click', () => {
                this.audio.playClick();
                this.onNavigate(GameType.Menu);
            });
            empty.appendChild(playBtn);
            this.container.appendChild(empty);
            return;
        }
        // Summary card
        const summaryCard = this.createSummaryCard(summary);
        this.container.appendChild(summaryCard);
        // Per-game-type breakdown
        const breakdownCard = this.createBreakdownCard(summary);
        this.container.appendChild(breakdownCard);
        // Recent sessions list
        const recentCard = this.createRecentCard(recent);
        this.container.appendChild(recentCard);
        // Action buttons
        const actions = createEl('div', 'history-actions');
        const menu = createEl('button', 'btn btn-primary', '🏠 Main Menu');
        menu.addEventListener('click', () => {
            this.audio.playClick();
            this.onNavigate(GameType.Menu);
        });
        const clear = createEl('button', 'btn btn-danger', '🗑️ Clear History');
        clear.addEventListener('click', () => {
            if (confirm('Are you sure you want to clear all history? This cannot be undone.')) {
                this.history.clearHistory();
                this.audio.playClick();
                this.enter(); // re-render
            }
        });
        actions.appendChild(menu);
        actions.appendChild(clear);
        this.container.appendChild(actions);
    }
    createSummaryCard(summary) {
        const card = createEl('div', 'card summary-card');
        const title = createEl('h2', 'card-title', "🏆 Your Child's Progress");
        card.appendChild(title);
        const rankEl = createEl('div', 'best-rank', `Best Rank: ${summary.bestRank}`);
        card.appendChild(rankEl);
        const statsGrid = createEl('div', 'stats-grid');
        statsGrid.appendChild(this.makeStat('🎮', 'Games Played', summary.totalGames.toString()));
        statsGrid.appendChild(this.makeStat('❓', 'Total Answered', summary.totalQuestions.toString()));
        statsGrid.appendChild(this.makeStat('✅', 'Correct', summary.totalCorrect.toString()));
        statsGrid.appendChild(this.makeStat('❌', 'Wrong', summary.totalWrong.toString()));
        const accuracyPct = Math.round(summary.overallAccuracy * 100);
        statsGrid.appendChild(this.makeStat('🎯', 'Accuracy', `${accuracyPct}%`));
        card.appendChild(statsGrid);
        return card;
    }
    createBreakdownCard(summary) {
        const card = createEl('div', 'card breakdown-card');
        const title = createEl('h2', 'card-title', '📋 By Game Type');
        card.appendChild(title);
        const list = createEl('div', 'breakdown-list');
        const gameTypes = [GameType.Counting, GameType.Addition, GameType.Subtraction, GameType.Quiz];
        let anyPlayed = false;
        for (const gt of gameTypes) {
            const stats = summary.byGameType[gt];
            if (!stats) {
                list.appendChild(this.makeBreakdownRow(GAME_TYPE_LABELS[gt], 0, 0, 0));
                continue;
            }
            anyPlayed = true;
            const acc = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0;
            list.appendChild(this.makeBreakdownRow(GAME_TYPE_LABELS[gt], stats.played, stats.correct, acc));
        }
        card.appendChild(list);
        return card;
    }
    makeBreakdownRow(label, played, correct, accuracy) {
        const row = createEl('div', 'breakdown-row');
        row.innerHTML = `
      <div class="bd-label">${label}</div>
      <div class="bd-played">${played} games</div>
      <div class="bd-correct">${correct} correct</div>
      <div class="bd-acc">${accuracy}%</div>
    `;
        return row;
    }
    makeStat(emoji, label, value) {
        const stat = createEl('div', 'stat-tile');
        stat.innerHTML = `
      <div class="stat-emoji">${emoji}</div>
      <div class="stat-value">${value}</div>
      <div class="stat-label">${label}</div>
    `;
        return stat;
    }
    createRecentCard(recent) {
        const card = createEl('div', 'card recent-card');
        const title = createEl('h2', 'card-title', '🕐 Recent Sessions');
        card.appendChild(title);
        const list = createEl('div', 'recent-list');
        recent.forEach((r) => {
            const item = createEl('div', 'recent-item');
            const date = new Date(r.date);
            const dateStr = this.formatDate(date);
            const accPct = Math.round(r.accuracy * 100);
            item.innerHTML = `
        <div class="ri-left">
          <div class="ri-game">${GAME_TYPE_LABELS[r.gameType] || r.gameType}</div>
          <div class="ri-date">${dateStr}</div>
        </div>
        <div class="ri-right">
          <div class="ri-score">✅ ${r.correct} &nbsp; ❌ ${r.wrong}</div>
          <div class="ri-acc">${accPct}%</div>
        </div>
        <div class="ri-rank">${r.rank}</div>
      `;
            list.appendChild(item);
        });
        card.appendChild(list);
        return card;
    }
    formatDate(date) {
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffMin = Math.floor(diffMs / 60000);
        const diffHr = Math.floor(diffMin / 60);
        const diffDay = Math.floor(diffHr / 24);
        if (diffMin < 1)
            return 'Just now';
        if (diffMin < 60)
            return `${diffMin} min ago`;
        if (diffHr < 24)
            return `${diffHr} hour${diffHr > 1 ? 's' : ''} ago`;
        if (diffDay < 7)
            return `${diffDay} day${diffDay > 1 ? 's' : ''} ago`;
        return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    }
}
//# sourceMappingURL=HistoryScene.js.map