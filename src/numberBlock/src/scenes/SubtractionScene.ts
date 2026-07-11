/**
 * SubtractionScene - "X minus Y equals?"
 */

import { MathQuestion, SceneCallback } from '../types.js';
import { QuestionScene, UnlimitedCallbacks } from './QuestionScene.js';

export class SubtractionScene extends QuestionScene {
  constructor(
    container: HTMLElement,
    onNavigate: SceneCallback,
    totalQuestions: number = 10,
    isUnlimited: boolean = false,
    callbacks?: UnlimitedCallbacks
  ) {
    super(container, onNavigate, 'Taking Away Blocks!', totalQuestions, isUnlimited, callbacks);
  }

  protected generateQuestion(): MathQuestion {
    return this.generator.generateSubtractionQuestion();
  }
}