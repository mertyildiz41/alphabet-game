/**
 * HistoryManager - Saves and retrieves game history using localStorage.
 * Tracks: total attempts, correct, wrong, rank (based on accuracy), and session history.
 */
const STORAGE_KEY = 'numberblocks_history';
const MAX_HISTORY = 1000; // Keep last 1000 games
/**
 * Calculates rank based on accuracy
 */
export function calculateRank(accuracy) {
    if (accuracy >= 0.95)
        return '👑 Math Master';
    if (accuracy >= 0.85)
        return '🏆 Champion';
    if (accuracy >= 0.70)
        return '🌟 Star';
    if (accuracy >= 0.50)
        return '🌿 Sprout';
    return '🌱 Seedling';
}
export class HistoryManager {
    constructor() { }
    static getInstance() {
        if (!HistoryManager.instance) {
            HistoryManager.instance = new HistoryManager();
        }
        return HistoryManager.instance;
    }
    /**
     * Gets all saved game results
     */
    getAllResults() {
        try {
            const stored = localStorage.getItem(STORAGE_KEY);
            if (!stored)
                return [];
            const parsed = JSON.parse(stored);
            return Array.isArray(parsed) ? parsed : [];
        }
        catch {
            return [];
        }
    }
    /**
     * Saves a new game result
     */
    saveResult(result) {
        const accuracy = result.correct / Math.max(1, result.totalQuestions);
        const newResult = {
            ...result,
            id: this.generateId(),
            date: new Date().toISOString(),
            accuracy,
            rank: calculateRank(accuracy),
        };
        const history = this.getAllResults();
        history.unshift(newResult); // Add to beginning
        // Keep only last MAX_HISTORY
        if (history.length > MAX_HISTORY) {
            history.length = MAX_HISTORY;
        }
        localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
        return newResult;
    }
    /**
     * Gets summary statistics across all games
     */
    getSummary() {
        const results = this.getAllResults();
        const totalQuestions = results.reduce((sum, r) => sum + r.totalQuestions, 0);
        const totalCorrect = results.reduce((sum, r) => sum + r.correct, 0);
        const totalWrong = results.reduce((sum, r) => sum + r.wrong, 0);
        const byGameType = {};
        for (const r of results) {
            if (!byGameType[r.gameType]) {
                byGameType[r.gameType] = { played: 0, correct: 0, total: 0 };
            }
            byGameType[r.gameType].played++;
            byGameType[r.gameType].correct += r.correct;
            byGameType[r.gameType].total += r.totalQuestions;
        }
        // Find best rank achieved
        const rankOrder = ['👑 Math Master', '🏆 Champion', '🌟 Star', '🌿 Sprout', '🌱 Seedling'];
        let bestRank = '🌱 Seedling';
        for (const r of results) {
            if (rankOrder.indexOf(r.rank) < rankOrder.indexOf(bestRank)) {
                bestRank = r.rank;
            }
        }
        return {
            totalGames: results.length,
            totalQuestions,
            totalCorrect,
            totalWrong,
            overallAccuracy: totalQuestions > 0 ? totalCorrect / totalQuestions : 0,
            bestRank,
            byGameType: byGameType,
        };
    }
    /**
     * Gets results filtered by game type
     */
    getByGameType(gameType) {
        const results = this.getAllResults();
        return results.filter(r => r.gameType === gameType);
    }
    /**
     * Gets recent results (last N games)
     */
    getRecent(limit = 10) {
        return this.getAllResults().slice(0, limit);
    }
    /**
     * Clears all history (for resetting)
     */
    clearHistory() {
        localStorage.removeItem(STORAGE_KEY);
    }
    /**
     * Generates a unique ID for a result
     */
    generateId() {
        return `game_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    }
}
//# sourceMappingURL=HistoryManager.js.map