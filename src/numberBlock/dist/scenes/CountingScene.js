/**
 * CountingScene - "How many blocks do you see?"
 */
import { QuestionScene } from './QuestionScene.js';
export class CountingScene extends QuestionScene {
    constructor(container, onNavigate, totalQuestions = 10, isUnlimited = false, callbacks) {
        super(container, onNavigate, 'Count the Blocks!', totalQuestions, isUnlimited, callbacks);
    }
    generateQuestion() {
        return this.generator.generateCountingQuestion();
    }
}
//# sourceMappingURL=CountingScene.js.map