/**
 * HistoryScene - Parent view showing the child's progress over time.
 * Shows overall stats, totals (answered, correct, wrong), rank, and recent sessions.
 */
import { SceneCallback } from '../types.js';
import { BaseScene } from './BaseScene.js';
export declare class HistoryScene extends BaseScene {
    private history;
    constructor(container: HTMLElement, onNavigate: SceneCallback);
    enter(): void;
    private createSummaryCard;
    private createBreakdownCard;
    private makeBreakdownRow;
    private makeStat;
    private createRecentCard;
    private formatDate;
}
