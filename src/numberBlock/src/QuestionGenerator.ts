/**
 * QuestionGenerator - Generates age-appropriate math questions for 4-5 year olds
 */

import { MathQuestion } from './types.js';
import { randomInt, shuffleArray, generateWrongAnswers, generateDistractors } from './utils/math.js';

export class QuestionGenerator {

  /**
   * Generates a counting question (e.g., "How many blocks do you see?")
   */
  public generateCountingQuestion(): MathQuestion {
    const count = randomInt(1, 10);
    return {
      type: 'counting',
      text: `How many blocks do you see?`,
      correctAnswer: count,
      visualCount: count,
      options: this.genOptions(count, 3),
    };
  }

  /**
   * Generates a number recognition question (e.g., "What number is this?")
   */
  public generateNumberRecognitionQuestion(): MathQuestion {
    const correct = randomInt(0, 10);
    const distractors = generateDistractors(correct, 3);
    const options = shuffleArray([correct, ...distractors]);

    return {
      type: 'number-recognition',
      text: `What number is this?`,
      correctAnswer: correct,
      options,
      visualCount: correct,
    };
  }

  /**
   * Generates an addition question (e.g., "One plus One equals...")
   * For 4-5 year olds, we keep it simple (sum <= 5)
   */
  public generateAdditionQuestion(): MathQuestion {
    const a = randomInt(0, 3);
    const b = randomInt(0, Math.min(5 - a, 3)); // Keep sum <= 5 for young kids
    const correct = a + b;

    return {
      type: 'addition',
      text: `${a} plus ${b} equals...`,
      correctAnswer: correct,
      options: this.genOptions(correct, 3),
    };
  }

  /**
   * Generates a subtraction question (e.g., "Three minus One equals...")
   * For 4-5 year olds, keep it very simple (numbers up to 5)
   */
  public generateSubtractionQuestion(): MathQuestion {
    const a = randomInt(1, 5);
    const b = randomInt(0, a); // Ensure result is not negative
    const correct = a - b;

    return {
      type: 'subtraction',
      text: `${a} minus ${b} equals...`,
      correctAnswer: correct,
      options: this.genOptions(correct, 3),
    };
  }

  /**
   * Generates a random question of any type
   */
  public generateRandomQuestion(): MathQuestion {
    const types = ['counting', 'addition', 'subtraction', 'number-recognition'] as const;
    const type = types[randomInt(0, types.length - 1)];

    switch (type) {
      case 'counting': return this.generateCountingQuestion();
      case 'addition': return this.generateAdditionQuestion();
      case 'subtraction': return this.generateSubtractionQuestion();
      case 'number-recognition': return this.generateNumberRecognitionQuestion();
    }
    return this.generateAdditionQuestion(); // fallback
  }

  /**
   * Helper to generate multiple choice options including correct answer
   */
  private genOptions(correct: number, numWrong: number): number[] {
    const wrong = generateWrongAnswers(correct, numWrong);
    return shuffleArray([correct, ...wrong]);
  }
}
