/**
 * AudioManager - Generates fun sound effects using the Web Audio API.
 * No external audio files needed - everything is synthesized.
 */
type SoundType = 'correct' | 'wrong' | 'click' | 'win' | 'encourage' | 'pop';
export declare class AudioManager {
    private static instance;
    private audioContext;
    private muted;
    private constructor();
    static getInstance(): AudioManager;
    private getContext;
    /**
     * Plays a simple tone with given frequency, duration, and type
     */
    private playTone;
    /**
     * Plays a "pop" sound for when blocks appear
     */
    playPop(): void;
    /**
     * Plays a correct/celebration sound - happy ascending notes
     */
    playCorrect(): void;
    /**
     * Plays a wrong answer sound - gentle, not discouraging
     */
    playWrong(): void;
    /**
     * Plays a click sound for buttons
     */
    playClick(): void;
    /**
     * Plays a big win fanfare
     */
    playWin(): void;
    /**
     * Plays an encouraging sound
     */
    playEncourage(): void;
    playSound(type: SoundType): void;
    setMuted(muted: boolean): void;
    isMuted(): boolean;
}
export {};
