/**
 * HistoryManager - Saves and retrieves game history using localStorage.
 * Tracks: total attempts, correct, wrong, rank (based on accuracy), and session history.
 */
import { GameType } from './types.js';
export interface GameResult {
    id: string;
    date: string;
    gameType: GameType;
    totalQuestions: number;
    correct: number;
    wrong: number;
    accuracy: number;
    rank: Rank;
}
export type Rank = '🌱 Seedling' | '🌿 Sprout' | '🌟 Star' | '🏆 Champion' | '👑 Math Master';
/**
 * Calculates rank based on accuracy
 */
export declare function calculateRank(accuracy: number): Rank;
export declare class HistoryManager {
    private static instance;
    private constructor();
    static getInstance(): HistoryManager;
    /**
     * Gets all saved game results
     */
    getAllResults(): GameResult[];
    /**
     * Saves a new game result
     */
    saveResult(result: Omit<GameResult, 'id' | 'date' | 'rank' | 'accuracy'>): GameResult;
    /**
     * Gets summary statistics across all games
     */
    getSummary(): {
        totalGames: number;
        totalQuestions: number;
        totalCorrect: number;
        totalWrong: number;
        overallAccuracy: number;
        bestRank: Rank;
        byGameType: Record<GameType, {
            played: number;
            correct: number;
            total: number;
        }>;
    };
    /**
     * Gets results filtered by game type
     */
    getByGameType(gameType: GameType): GameResult[];
    /**
     * Gets recent results (last N games)
     */
    getRecent(limit?: number): GameResult[];
    /**
     * Clears all history (for resetting)
     */
    clearHistory(): void;
    /**
     * Generates a unique ID for a result
     */
    private generateId;
}
