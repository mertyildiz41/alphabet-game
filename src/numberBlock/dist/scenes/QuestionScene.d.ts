/**
 * QuestionScene - Base class for scenes that ask math questions.
 * Supports both fixed (10 questions) and unlimited mode.
 * Saves results to history for parent tracking.
 */
import { MathQuestion, GameType, SceneCallback } from '../types.js';
import { QuestionGenerator } from '../QuestionGenerator.js';
import { BaseScene } from './BaseScene.js';
import { HistoryManager, GameResult } from '../HistoryManager.js';
export interface UnlimitedCallbacks {
    onUpdateStats: (correct: number, wrong: number, total: number) => void;
    onSaveResult: (result: Omit<GameResult, 'id' | 'date' | 'rank' | 'accuracy'>) => void;
}
export declare abstract class QuestionScene extends BaseScene {
    protected generator: QuestionGenerator;
    protected history: HistoryManager;
    protected currentQuestion: MathQuestion | null;
    protected correct: number;
    protected wrong: number;
    protected questionNumber: number;
    protected totalQuestions: number;
    protected answered: boolean;
    protected sceneTitle: string;
    protected isUnlimited: boolean;
    protected callbacks: UnlimitedCallbacks | null;
    private statsEl;
    constructor(container: HTMLElement, onNavigate: SceneCallback, title: string, totalQuestions?: number, isUnlimited?: boolean, callbacks?: UnlimitedCallbacks);
    /**
     * Subclasses implement this to generate the next question.
     */
    protected abstract generateQuestion(): MathQuestion;
    enter(data?: {
        unlimited?: boolean;
        callbacks?: UnlimitedCallbacks;
    }): void;
    protected showNextQuestion(): void;
    protected renderQuestion(): void;
    protected createStatsBar(): HTMLElement;
    protected updateStatsDisplay(): void;
    /**
     * Renders the visual representation based on the question type.
     */
    protected renderVisual(parent: HTMLElement): void;
    protected renderAdditionVisual(parent: HTMLElement, a: number, b: number): void;
    protected renderSubtractionVisual(parent: HTMLElement, a: number, b: number): void;
    protected renderAnswers(parent: HTMLElement): void;
    protected renderNumberInput(parent: HTMLElement): void;
    protected handleAnswer(selected: number, button: HTMLElement): void;
    protected showFeedbackCharacter(isHappy: boolean): void;
    protected saveAndShowResults(): void;
    protected getGameType(): GameType;
    protected showResultsPage(result: GameResult): void;
}
