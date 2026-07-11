/**
 * QuizScene - Mixed questions of all types for a fun challenge.
 */
import { MathQuestion, SceneCallback } from '../types.js';
import { QuestionScene, UnlimitedCallbacks } from './QuestionScene.js';
export declare class QuizScene extends QuestionScene {
    constructor(container: HTMLElement, onNavigate: SceneCallback, totalQuestions?: number, isUnlimited?: boolean, callbacks?: UnlimitedCallbacks);
    protected generateQuestion(): MathQuestion;
}
