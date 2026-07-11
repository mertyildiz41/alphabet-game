/**
 * AdditionScene - "X plus Y equals?"
 */
import { QuestionScene } from './QuestionScene.js';
export class AdditionScene extends QuestionScene {
    constructor(container, onNavigate, totalQuestions = 10, isUnlimited = false, callbacks) {
        super(container, onNavigate, 'Adding Blocks!', totalQuestions, isUnlimited, callbacks);
    }
    generateQuestion() {
        return this.generator.generateAdditionQuestion();
    }
}
//# sourceMappingURL=AdditionScene.js.map