/**
 * AudioManager - Generates fun sound effects using the Web Audio API.
 * No external audio files needed - everything is synthesized.
 */
export class AudioManager {
    constructor() {
        this.audioContext = null;
        this.muted = false;
    }
    static getInstance() {
        if (!AudioManager.instance) {
            AudioManager.instance = new AudioManager();
        }
        return AudioManager.instance;
    }
    getContext() {
        if (this.muted)
            return null;
        if (!this.audioContext) {
            const AudioContextClass = window.AudioContext ||
                window.webkitAudioContext;
            if (AudioContextClass) {
                this.audioContext = new AudioContextClass();
            }
        }
        // Resume context if it was suspended (often the case until user interaction)
        if (this.audioContext && this.audioContext.state === 'suspended') {
            this.audioContext.resume().catch(() => { });
        }
        return this.audioContext;
    }
    /**
     * Plays a simple tone with given frequency, duration, and type
     */
    playTone(frequency, duration, type = 'sine', volume = 0.2, startTime = 0) {
        const ctx = this.getContext();
        if (!ctx)
            return;
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();
        oscillator.type = type;
        oscillator.frequency.setValueAtTime(frequency, ctx.currentTime + startTime);
        // Smooth fade out to avoid clicks
        gainNode.gain.setValueAtTime(volume, ctx.currentTime + startTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startTime + duration);
        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);
        oscillator.start(ctx.currentTime + startTime);
        oscillator.stop(ctx.currentTime + startTime + duration);
    }
    /**
     * Plays a "pop" sound for when blocks appear
     */
    playPop() {
        const ctx = this.getContext();
        if (!ctx)
            return;
        // A short rising chirp
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(800, ctx.currentTime + 0.1);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
    }
    /**
     * Plays a correct/celebration sound - happy ascending notes
     */
    playCorrect() {
        const notes = [523.25, 659.25, 783.99, 1046.5]; // C, E, G, C (one octave up)
        notes.forEach((freq, i) => {
            this.playTone(freq, 0.15, 'triangle', 0.18, i * 0.1);
        });
    }
    /**
     * Plays a wrong answer sound - gentle, not discouraging
     */
    playWrong() {
        // A gentle descending tone - "aw, try again"
        this.playTone(392, 0.2, 'sine', 0.15, 0); // G
        this.playTone(349.23, 0.25, 'sine', 0.15, 0.15); // F
    }
    /**
     * Plays a click sound for buttons
     */
    playClick() {
        this.playTone(800, 0.05, 'square', 0.08);
    }
    /**
     * Plays a big win fanfare
     */
    playWin() {
        const melody = [
            { freq: 523.25, time: 0 }, // C
            { freq: 659.25, time: 0.15 }, // E
            { freq: 783.99, time: 0.3 }, // G
            { freq: 1046.5, time: 0.45 }, // C high
            { freq: 783.99, time: 0.6 }, // G
            { freq: 1046.5, time: 0.75 }, // C high
        ];
        melody.forEach(({ freq, time }) => {
            this.playTone(freq, 0.2, 'triangle', 0.2, time);
        });
    }
    /**
     * Plays an encouraging sound
     */
    playEncourage() {
        this.playTone(659.25, 0.15, 'triangle', 0.15, 0); // E
        this.playTone(880, 0.2, 'triangle', 0.15, 0.12); // A
    }
    playSound(type) {
        switch (type) {
            case 'correct':
                this.playCorrect();
                break;
            case 'wrong':
                this.playWrong();
                break;
            case 'click':
                this.playClick();
                break;
            case 'win':
                this.playWin();
                break;
            case 'encourage':
                this.playEncourage();
                break;
            case 'pop':
                this.playPop();
                break;
        }
    }
    setMuted(muted) {
        this.muted = muted;
    }
    isMuted() {
        return this.muted;
    }
}
//# sourceMappingURL=AudioManager.js.map