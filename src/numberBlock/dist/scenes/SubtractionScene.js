/**
 * SubtractionScene - "X minus Y equals?"
 */
import { QuestionScene } from './QuestionScene.js';
export class SubtractionScene extends QuestionScene {
    constructor(container, onNavigate, totalQuestions = 10, isUnlimited = false, callbacks) {
        super(container, onNavigate, 'Taking Away Blocks!', totalQuestions, isUnlimited, callbacks);
    }
    generateQuestion() {
        return this.generator.generateSubtractionQuestion();
    }
}
//# sourceMappingURL=SubtractionScene.js.map