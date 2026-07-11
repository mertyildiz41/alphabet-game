/**
 * CountingScene - "How many blocks do you see?"
 */

import { MathQuestion, SceneCallback } from '../types.js';
import { QuestionScene, UnlimitedCallbacks } from './QuestionScene.js';
import { HistoryManager } from '../HistoryManager.js';

export class CountingScene extends QuestionScene {
  constructor(
    container: HTMLElement,
    onNavigate: SceneCallback,
    totalQuestions: number = 10,
    isUnlimited: boolean = false,
    callbacks?: UnlimitedCallbacks
  ) {
    super(container, onNavigate, 'Count the Blocks!', totalQuestions, isUnlimited, callbacks);
  }

  protected generateQuestion(): MathQuestion {
    return this.generator.generateCountingQuestion();
  }
}