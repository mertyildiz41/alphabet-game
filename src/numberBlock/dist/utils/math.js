/**
 * Math utility functions for the game
 */
/**
 * Generates a random integer between min and max (inclusive)
 */
export function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}
/**
 * Shuffles an array in place and returns it
 */
export function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}
/**
 * Generates wrong answers that are close to the correct answer
 * Ensures no duplicates and excludes the correct answer
 */
export function generateWrongAnswers(correct, count) {
    const wrong = [];
    let attempt = 0;
    while (wrong.length < count && attempt < 30) {
        const offset = randomInt(1, Math.max(3, Math.ceil(correct * 0.5) + 1));
        const candidates = [correct + offset, correct - offset].filter((n) => n >= 0 && n !== correct && !wrong.includes(n));
        for (const candidate of candidates) {
            if (wrong.length < count) {
                wrong.push(candidate);
            }
        }
        attempt++;
    }
    // If we still don't have enough, add some random ones
    while (wrong.length < count) {
        const randomWrong = randomInt(0, 10);
        if (randomWrong !== correct && !wrong.includes(randomWrong)) {
            wrong.push(randomWrong);
        }
    }
    return wrong.slice(0, count);
}
/**
 * Generates distractors for number recognition (numbers visually similar or nearby)
 */
export function generateDistractors(correct, count) {
    // For small kids, distractors are just nearby numbers
    const candidates = [];
    for (let offset = 1; offset <= 3; offset++) {
        if (correct - offset >= 0)
            candidates.push(correct - offset);
        if (correct + offset <= 10)
            candidates.push(correct + offset);
    }
    // shuffle and take first count
    const shuffled = shuffleArray([...candidates]);
    return shuffled.slice(0, count);
}
//# sourceMappingURL=math.js.map