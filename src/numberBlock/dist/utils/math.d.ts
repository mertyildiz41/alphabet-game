/**
 * Math utility functions for the game
 */
/**
 * Generates a random integer between min and max (inclusive)
 */
export declare function randomInt(min: number, max: number): number;
/**
 * Shuffles an array in place and returns it
 */
export declare function shuffleArray<T>(array: T[]): T[];
/**
 * Generates wrong answers that are close to the correct answer
 * Ensures no duplicates and excludes the correct answer
 */
export declare function generateWrongAnswers(correct: number, count: number): number[];
/**
 * Generates distractors for number recognition (numbers visually similar or nearby)
 */
export declare function generateDistractors(correct: number, count: number): number[];
