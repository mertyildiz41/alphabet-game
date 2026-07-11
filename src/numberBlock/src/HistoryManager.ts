/**
 * HistoryManager - Saves and retrieves game history using localStorage.
 * Tracks: total attempts, correct, wrong, rank (based on accuracy), and session history.
 */

import { GameType } from './types.js';

export interface GameResult {
  id: string;
  date: string; // ISO string
  gameType: GameType;
  totalQuestions: number;
  correct: number;
  wrong: number;
  accuracy: number; // 0-1
  rank: Rank;
}

export type Rank = '🌱 Seedling' | '🌿 Sprout' | '🌟 Star' | '🏆 Champion' | '👑 Math Master';

const STORAGE_KEY = 'numberblocks_history';
const MAX_HISTORY = 1000; // Keep last 1000 games

/**
 * Calculates rank based on accuracy
 */
export function calculateRank(accuracy: number): Rank {
  if (accuracy >= 0.95) return '👑 Math Master';
  if (accuracy >= 0.85) return '🏆 Champion';
  if (accuracy >= 0.70) return '🌟 Star';
  if (accuracy >= 0.50) return '🌿 Sprout';
  return '🌱 Seedling';
}

export class HistoryManager {
  private static instance: HistoryManager;

  private constructor() {}

  public static getInstance(): HistoryManager {
    if (!HistoryManager.instance) {
      HistoryManager.instance = new HistoryManager();
    }
    return HistoryManager.instance;
  }

  /**
   * Gets all saved game results
   */
  public getAllResults(): GameResult[] {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (!stored) return [];
      const parsed = JSON.parse(stored);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  /**
   * Saves a new game result
   */
  public saveResult(result: Omit<GameResult, 'id' | 'date' | 'rank' | 'accuracy'>): GameResult {
    const accuracy = result.correct / Math.max(1, result.totalQuestions);
    const newResult: GameResult = {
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
  public getSummary(): {
    totalGames: number;
    totalQuestions: number;
    totalCorrect: number;
    totalWrong: number;
    overallAccuracy: number;
    bestRank: Rank;
    byGameType: Record<GameType, { played: number; correct: number; total: number }>;
  } {
    const results = this.getAllResults();
    const totalQuestions = results.reduce((sum, r) => sum + r.totalQuestions, 0);
    const totalCorrect = results.reduce((sum, r) => sum + r.correct, 0);
    const totalWrong = results.reduce((sum, r) => sum + r.wrong, 0);

    const byGameType: Record<string, { played: number; correct: number; total: number }> = {};
    for (const r of results) {
      if (!byGameType[r.gameType]) {
        byGameType[r.gameType] = { played: 0, correct: 0, total: 0 };
      }
      byGameType[r.gameType].played++;
      byGameType[r.gameType].correct += r.correct;
      byGameType[r.gameType].total += r.totalQuestions;
    }

    // Find best rank achieved
    const rankOrder: Rank[] = ['👑 Math Master', '🏆 Champion', '🌟 Star', '🌿 Sprout', '🌱 Seedling'];
    let bestRank: Rank = '🌱 Seedling';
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
      byGameType: byGameType as any,
    };
  }

  /**
   * Gets results filtered by game type
   */
  public getByGameType(gameType: GameType): GameResult[] {
    const results = this.getAllResults();
    return results.filter(r => r.gameType === gameType);
  }

  /**
   * Gets recent results (last N games)
   */
  public getRecent(limit: number = 10): GameResult[] {
    return this.getAllResults().slice(0, limit);
  }

  /**
   * Clears all history (for resetting)
   */
  public clearHistory(): void {
    localStorage.removeItem(STORAGE_KEY);
  }

  /**
   * Generates a unique ID for a result
   */
  private generateId(): string {
    return `game_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
}