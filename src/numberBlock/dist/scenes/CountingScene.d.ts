/**
 * CountingScene - "How many blocks do you see?"
 */
import { MathQuestion, SceneCallback } from '../types.js';
import { QuestionScene, UnlimitedCallbacks } from './QuestionScene.js';
export declare class CountingScene extends QuestionScene {
    constructor(container: HTMLElement, onNavigate: SceneCallback, totalQuestions?: number, isUnlimited?: boolean, callbacks?: UnlimitedCallbacks);
    protected generateQuestion(): MathQuestion;
}
