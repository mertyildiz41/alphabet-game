/**
 * QuizScene - Mixed questions of all types for a fun challenge.
 */
import { QuestionScene } from './QuestionScene.js';
export class QuizScene extends QuestionScene {
    constructor(container, onNavigate, totalQuestions = 10, isUnlimited = false, callbacks) {
        super(container, onNavigate, 'Mixed Up Quiz!', totalQuestions, isUnlimited, callbacks);
    }
    generateQuestion() {
        return this.generator.generateRandomQuestion();
    }
}
//# sourceMappingURL=QuizScene.js.map