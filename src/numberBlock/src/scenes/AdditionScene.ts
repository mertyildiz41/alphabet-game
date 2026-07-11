/**
 * AdditionScene - "X plus Y equals?"
 */

import { MathQuestion, SceneCallback } from '../types.js';
import { QuestionScene, UnlimitedCallbacks } from './QuestionScene.js';

export class AdditionScene extends QuestionScene {
  constructor(
    container: HTMLElement,
    onNavigate: SceneCallback,
    totalQuestions: number = 10,
    isUnlimited: boolean = false,
    callbacks?: UnlimitedCallbacks
  ) {
    super(container, onNavigate, 'Adding Blocks!', totalQuestions, isUnlimited, callbacks);
  }

  protected generateQuestion(): MathQuestion {
    return this.generator.generateAdditionQuestion();
  }
}