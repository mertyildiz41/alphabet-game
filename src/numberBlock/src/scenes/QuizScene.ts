/**
 * QuizScene - Mixed questions of all types for a fun challenge.
 */

import { MathQuestion, SceneCallback } from '../types.js';
import { QuestionScene, UnlimitedCallbacks } from './QuestionScene.js';

export class QuizScene extends QuestionScene {
  constructor(
    container: HTMLElement,
    onNavigate: SceneCallback,
    totalQuestions: number = 10,
    isUnlimited: boolean = false,
    callbacks?: UnlimitedCallbacks
  ) {
    super(container, onNavigate, 'Mixed Up Quiz!', totalQuestions, isUnlimited, callbacks);
  }

  protected generateQuestion(): MathQuestion {
    return this.generator.generateRandomQuestion();
  }
}