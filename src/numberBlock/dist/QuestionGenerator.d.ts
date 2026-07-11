/**
 * QuestionGenerator - Generates age-appropriate math questions for 4-5 year olds
 */
import { MathQuestion } from './types.js';
export declare class QuestionGenerator {
    /**
     * Generates a counting question (e.g., "How many blocks do you see?")
     */
    generateCountingQuestion(): MathQuestion;
    /**
     * Generates a number recognition question (e.g., "What number is this?")
     */
    generateNumberRecognitionQuestion(): MathQuestion;
    /**
     * Generates an addition question (e.g., "One plus One equals...")
     * For 4-5 year olds, we keep it simple (sum <= 5)
     */
    generateAdditionQuestion(): MathQuestion;
    /**
     * Generates a subtraction question (e.g., "Three minus One equals...")
     * For 4-5 year olds, keep it very simple (numbers up to 5)
     */
    generateSubtractionQuestion(): MathQuestion;
    /**
     * Generates a random question of any type
     */
    generateRandomQuestion(): MathQuestion;
    /**
     * Helper to generate multiple choice options including correct answer
     */
    private genOptions;
}
