/**
 * QuestionScene - Base class for scenes that ask math questions.
 * Supports both fixed (10 questions) and unlimited mode.
 * Saves results to history for parent tracking.
 */
import { GameType } from '../types.js';
import { createEl, showMessage } from '../utils/dom.js';
import { QuestionGenerator } from '../QuestionGenerator.js';
import { NumberBlockCharacter, createVisualBlockCount } from '../NumberBlockCharacter.js';
import { BaseScene } from './BaseScene.js';
import { HistoryManager } from '../HistoryManager.js';
const ENCOURAGEMENTS = [
    'Great job! 🎉',
    'You did it! ⭐',
    'Awesome! 👏',
    'Wonderful! 🌟',
    'You are so smart! 😊',
    'Perfect! 🎈',
];
const TRY_AGAINS = [
    'Almost! Try again 💪',
    "That's okay, try once more! 🙂",
    'Give it another go! 🌈',
    'You can do it! ✨',
];
const HINTS = [
    'Count the blocks slowly: 1, 2, 3...',
    'Use your fingers to help count!',
    'Look carefully at the blocks.',
];
export class QuestionScene extends BaseScene {
    constructor(container, onNavigate, title, totalQuestions = 10, isUnlimited = false, callbacks) {
        super(container, onNavigate);
        this.currentQuestion = null;
        this.correct = 0;
        this.wrong = 0;
        this.questionNumber = 0;
        this.answered = false;
        this.callbacks = null;
        this.statsEl = null;
        this.generator = new QuestionGenerator();
        this.history = HistoryManager.getInstance();
        this.sceneTitle = title;
        this.totalQuestions = totalQuestions;
        this.isUnlimited = isUnlimited;
        this.callbacks = callbacks || null;
    }
    enter(data) {
        if (data?.unlimited !== undefined) {
            this.isUnlimited = data.unlimited;
        }
        if (data?.callbacks) {
            this.callbacks = data.callbacks;
        }
        this.correct = 0;
        this.wrong = 0;
        this.questionNumber = 0;
        this.showNextQuestion();
    }
    showNextQuestion() {
        this.answered = false;
        if (!this.isUnlimited && this.questionNumber >= this.totalQuestions) {
            this.saveAndShowResults();
            return;
        }
        this.questionNumber++;
        this.currentQuestion = this.generateQuestion();
        this.renderQuestion();
    }
    renderQuestion() {
        this.prepareContainer();
        this.audio.playPop();
        // Top bar with mode indicator
        const topBar = this.createTopBar(this.sceneTitle);
        const modeBadge = createEl('span', 'mode-badge', this.isUnlimited ? '♾️ Unlimited' : `📋 Q ${this.questionNumber}/${this.totalQuestions}`);
        topBar.appendChild(modeBadge);
        this.container.appendChild(topBar);
        // Stats bar (live updating)
        const statsBar = this.createStatsBar();
        this.container.appendChild(statsBar);
        // Question card
        const card = createEl('div', 'question-card');
        const questionText = createEl('h2', 'question-text', this.currentQuestion.text);
        card.appendChild(questionText);
        // Visual representation area
        const visualArea = createEl('div', 'visual-area');
        this.renderVisual(visualArea);
        card.appendChild(visualArea);
        // Answers area
        const answersArea = createEl('div', 'answers-area');
        this.renderAnswers(answersArea);
        card.appendChild(answersArea);
        // Stop button for unlimited mode
        if (this.isUnlimited) {
            const stopBtn = createEl('button', 'btn btn-stop', '🛑 Stop & See Results');
            stopBtn.addEventListener('click', () => {
                this.audio.playClick();
                this.saveAndShowResults();
            });
            card.appendChild(stopBtn);
        }
        this.container.appendChild(card);
    }
    createStatsBar() {
        const statsBar = createEl('div', 'stats-bar');
        const liveStats = createEl('div', 'live-stats');
        liveStats.innerHTML = `✅ <strong>${this.correct}</strong> &nbsp;|&nbsp; ❌ <strong>${this.wrong}</strong>`;
        if (this.isUnlimited) {
            const total = this.correct + this.wrong;
            const accuracy = total > 0 ? Math.round((this.correct / total) * 100) : 0;
            const accuracyEl = createEl('span', 'accuracy-display', `| 🎯 ${accuracy}%`);
            liveStats.appendChild(accuracyEl);
        }
        else {
            const remaining = this.totalQuestions - (this.correct + this.wrong);
            const remainingEl = createEl('span', 'remaining-display', `| ⏱️ ${remaining} left`);
            liveStats.appendChild(remainingEl);
        }
        statsBar.appendChild(liveStats);
        this.statsEl = liveStats;
        return statsBar;
    }
    updateStatsDisplay() {
        if (!this.statsEl)
            return;
        if (this.isUnlimited) {
            const total = this.correct + this.wrong;
            const accuracy = total > 0 ? Math.round((this.correct / total) * 100) : 0;
            this.statsEl.innerHTML = `✅ <strong>${this.correct}</strong> &nbsp;|&nbsp; ❌ <strong>${this.wrong}</strong> | 🎯 ${accuracy}%`;
        }
        else {
            const remaining = this.totalQuestions - (this.correct + this.wrong);
            this.statsEl.innerHTML = `✅ <strong>${this.correct}</strong> &nbsp;|&nbsp; ❌ <strong>${this.wrong}</strong> | ⏱️ ${remaining} left`;
        }
        // Notify parent for menu display
        if (this.callbacks?.onUpdateStats) {
            this.callbacks.onUpdateStats(this.correct, this.wrong, this.correct + this.wrong);
        }
    }
    /**
     * Renders the visual representation based on the question type.
     */
    renderVisual(parent) {
        const q = this.currentQuestion;
        const wrap = createEl('div', 'visual-blocks-wrap');
        switch (q.type) {
            case 'counting':
            case 'number-recognition': {
                if (q.type === 'number-recognition') {
                    new NumberBlockCharacter(wrap, q.correctAnswer, 1.2);
                }
                else {
                    createVisualBlockCount(wrap, q.visualCount || q.correctAnswer, { scale: 1, columns: 5 });
                }
                break;
            }
            case 'addition': {
                const match = q.text.match(/(\d+)\s*plus\s*(\d+)/i);
                const a = match ? parseInt(match[1], 10) : 0;
                const b = match ? parseInt(match[2], 10) : 0;
                this.renderAdditionVisual(wrap, a, b);
                break;
            }
            case 'subtraction': {
                const match = q.text.match(/(\d+)\s*minus\s*(\d+)/i);
                const a = match ? parseInt(match[1], 10) : 0;
                const b = match ? parseInt(match[2], 10) : 0;
                this.renderSubtractionVisual(wrap, a, b);
                break;
            }
        }
        parent.appendChild(wrap);
    }
    renderAdditionVisual(parent, a, b) {
        const equation = createEl('div', 'equation-visual');
        equation.style.display = 'flex';
        equation.style.alignItems = 'center';
        equation.style.gap = '16px';
        equation.style.flexWrap = 'wrap';
        equation.style.justifyContent = 'center';
        if (a > 0) {
            const groupA = createEl('div', 'block-group');
            createVisualBlockCount(groupA, a, { scale: 0.9, columns: a });
            equation.appendChild(groupA);
        }
        else {
            equation.appendChild(createEl('div', 'empty-group', '0'));
        }
        const plus = createEl('div', 'operator', '+');
        plus.style.fontSize = '40px';
        plus.style.fontWeight = 'bold';
        equation.appendChild(plus);
        if (b > 0) {
            const groupB = createEl('div', 'block-group');
            createVisualBlockCount(groupB, b, { scale: 0.9, columns: b });
            equation.appendChild(groupB);
        }
        else {
            equation.appendChild(createEl('div', 'empty-group', '0'));
        }
        const equals = createEl('div', 'operator', '= ?');
        equals.style.fontSize = '40px';
        equals.style.fontWeight = 'bold';
        equation.appendChild(equals);
        parent.appendChild(equation);
    }
    renderSubtractionVisual(parent, a, b) {
        const equation = createEl('div', 'equation-visual');
        equation.style.display = 'flex';
        equation.style.alignItems = 'center';
        equation.style.gap = '16px';
        equation.style.flexWrap = 'wrap';
        equation.style.justifyContent = 'center';
        const group = createEl('div', 'block-group subtraction-group');
        group.style.display = 'flex';
        group.style.flexDirection = 'column';
        group.style.gap = '8px';
        group.style.alignItems = 'center';
        const remaining = a - b;
        const taken = b;
        const blockColorMap = NumberBlockCharacter.getColorMap();
        if (remaining > 0) {
            const remainingRow = createEl('div', 'remaining-row');
            remainingRow.style.display = 'flex';
            remainingRow.style.gap = '8px';
            for (let i = 0; i < remaining; i++) {
                const block = createEl('div', 'mini-block');
                const color = blockColorMap[(i % 10) + 1];
                block.style.cssText = `width:30px;height:30px;background:${color.main};border:2px solid ${color.dark};border-radius:6px;`;
                remainingRow.appendChild(block);
            }
            group.appendChild(remainingRow);
        }
        if (taken > 0) {
            const takenRow = createEl('div', 'taken-row');
            takenRow.style.display = 'flex';
            takenRow.style.gap = '8px';
            for (let i = 0; i < taken; i++) {
                const block = createEl('div', 'mini-block taken');
                block.style.cssText = `width:30px;height:30px;background:#bbb;border:2px solid #999;border-radius:6px;position:relative;opacity:0.6;`;
                const x = createEl('span', '', '✕');
                x.style.cssText = 'position:absolute;font-size:20px;color:#666;font-weight:bold;top:50%;left:50%;transform:translate(-50%,-50%);';
                block.appendChild(x);
                takenRow.appendChild(block);
            }
            group.appendChild(takenRow);
        }
        equation.appendChild(group);
        const equals = createEl('div', 'operator', '= ?');
        equals.style.fontSize = '40px';
        equals.style.fontWeight = 'bold';
        equation.appendChild(equals);
        parent.appendChild(equation);
    }
    renderAnswers(parent) {
        const q = this.currentQuestion;
        if (!q.options || q.options.length === 0) {
            this.renderNumberInput(parent);
            return;
        }
        q.options.forEach((option) => {
            const button = createEl('button', 'btn btn-answer', option.toString());
            button.addEventListener('click', () => {
                if (this.answered)
                    return;
                this.handleAnswer(option, button);
            });
            parent.appendChild(button);
        });
    }
    renderNumberInput(parent) {
        const input = createEl('input', 'number-input');
        input.type = 'number';
        input.min = '0';
        input.max = '20';
        input.placeholder = '?';
        input.setAttribute('inputmode', 'numeric');
        input.setAttribute('autocomplete', 'off');
        const submit = createEl('button', 'btn btn-submit', 'Check!');
        submit.addEventListener('click', () => {
            if (this.answered)
                return;
            const value = parseInt(input.value, 10);
            if (isNaN(value)) {
                showMessage('Pick a number! 🔢', 'hint');
                return;
            }
            this.handleAnswer(value, submit);
        });
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter')
                submit.click();
        });
        // Mobile: wrap in a flex container for better layout
        const inputWrapper = createEl('div', 'number-input-wrapper');
        inputWrapper.style.display = 'flex';
        inputWrapper.style.flexDirection = 'column';
        inputWrapper.style.alignItems = 'center';
        inputWrapper.style.gap = '12px';
        inputWrapper.appendChild(input);
        inputWrapper.appendChild(submit);
        parent.appendChild(inputWrapper);
    }
    handleAnswer(selected, button) {
        this.answered = true;
        const q = this.currentQuestion;
        const correct = selected === q.correctAnswer;
        if (correct) {
            this.audio.playCorrect();
            this.correct++;
            button.classList.add('correct');
            const msg = ENCOURAGEMENTS[Math.floor(Math.random() * ENCOURAGEMENTS.length)];
            showMessage(msg, 'success');
            this.showFeedbackCharacter(true);
            this.updateStatsDisplay();
            setTimeout(() => this.showNextQuestion(), 1200);
        }
        else {
            this.audio.playWrong();
            this.wrong++;
            button.classList.add('wrong');
            const allButtons = this.container.querySelectorAll('.btn-answer');
            allButtons.forEach((btn) => {
                if (parseInt(btn.textContent || '', 10) === q.correctAnswer) {
                    btn.classList.add('correct-hint');
                }
            });
            const msg = TRY_AGAINS[Math.floor(Math.random() * TRY_AGAINS.length)];
            showMessage(`${msg} (The answer is ${q.correctAnswer})`, 'hint');
            this.showFeedbackCharacter(false);
            this.updateStatsDisplay();
            setTimeout(() => this.showNextQuestion(), 1800);
        }
    }
    showFeedbackCharacter(isHappy) {
        const overlay = createEl('div', 'feedback-character');
        const characterWrap = createEl('div', 'character-wrap');
        const num = Math.max(1, Math.min(10, this.currentQuestion.correctAnswer));
        const character = new NumberBlockCharacter(characterWrap, num, 1.5);
        character.bounce();
        overlay.appendChild(characterWrap);
        const speech = createEl('div', 'speech-bubble');
        speech.textContent = isHappy
            ? ENCOURAGEMENTS[Math.floor(Math.random() * ENCOURAGEMENTS.length)]
            : HINTS[Math.floor(Math.random() * HINTS.length)];
        overlay.appendChild(speech);
        this.container.appendChild(overlay);
        setTimeout(() => {
            overlay.remove();
        }, 1800);
    }
    saveAndShowResults() {
        const total = this.correct + this.wrong;
        // Save to history
        const result = this.history.saveResult({
            gameType: this.getGameType(),
            totalQuestions: total,
            correct: this.correct,
            wrong: this.wrong,
        });
        // Notify parent
        if (this.callbacks?.onSaveResult) {
            this.callbacks.onSaveResult({
                gameType: this.getGameType(),
                totalQuestions: total,
                correct: this.correct,
                wrong: this.wrong,
            });
        }
        this.showResultsPage(result);
    }
    getGameType() {
        if (this instanceof QuestionScene) {
            const name = this.constructor.name;
            if (name.includes('Counting'))
                return GameType.Counting;
            if (name.includes('Addition'))
                return GameType.Addition;
            if (name.includes('Subtraction'))
                return GameType.Subtraction;
            if (name.includes('Quiz'))
                return GameType.Quiz;
        }
        return GameType.Quiz;
    }
    showResultsPage(result) {
        this.prepareContainer();
        this.audio.playWin();
        this.container.appendChild(this.createTopBar(this.sceneTitle));
        const results = createEl('div', 'results-card');
        const title = createEl('h1', 'results-title', '🎉 Great Session! 🎉');
        const scoreText = createEl('p', 'results-score', `You answered ${result.correct} out of ${result.totalQuestions} correctly!`);
        const rankText = createEl('p', 'results-rank', `Rank: ${result.rank}`);
        const accuracy = Math.round(result.accuracy * 100);
        const accuracyText = createEl('p', 'results-accuracy', `Accuracy: ${accuracy}%`);
        const message = createEl('p', 'results-message');
        if (accuracy >= 85) {
            message.textContent = 'Amazing! You are a math superstar! 🌟';
        }
        else if (accuracy >= 60) {
            message.textContent = 'Good work! Keep practicing! 💪';
        }
        else if (result.totalQuestions > 0) {
            message.textContent = 'Nice try! Practice makes perfect! 🌈';
        }
        else {
            message.textContent = 'Try answering at least one question! 🙂';
        }
        const playAgain = createEl('button', 'btn btn-primary', '🔁 Play Again');
        playAgain.addEventListener('click', () => {
            this.audio.playClick();
            this.enter();
        });
        const menu = createEl('button', 'btn btn-secondary', '🏠 Main Menu');
        menu.addEventListener('click', () => {
            this.audio.playClick();
            this.onNavigate(GameType.Menu);
        });
        results.appendChild(title);
        results.appendChild(rankText);
        results.appendChild(accuracyText);
        results.appendChild(scoreText);
        results.appendChild(message);
        results.appendChild(playAgain);
        results.appendChild(menu);
        this.container.appendChild(results);
    }
}
//# sourceMappingURL=QuestionScene.js.map