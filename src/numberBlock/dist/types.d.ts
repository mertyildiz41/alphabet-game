/**
 * Shared types and interfaces for the NumberBlocks game
 */
export interface Position {
    x: number;
    y: number;
}
export interface BlockColor {
    main: string;
    dark: string;
    light: string;
}
export declare enum GameType {
    Menu = "menu",
    Counting = "counting",
    Addition = "addition",
    Subtraction = "subtraction",
    Quiz = "quiz",
    History = "history"
}
export interface MathQuestion {
    type: 'counting' | 'addition' | 'subtraction' | 'number-recognition';
    text: string;
    correctAnswer: number;
    options?: number[];
    visualCount?: number;
}
export interface GameConfig {
    maxNumber: number;
    gameDuration: number;
    showHints: boolean;
}
export interface CharacterEmotion {
    type: 'happy' | 'thinking' | 'excited' | 'encouraging';
    message?: string;
}
export type SceneCallback = (sceneName: GameType, data?: any) => void;
