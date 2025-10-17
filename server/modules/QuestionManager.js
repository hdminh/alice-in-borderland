const fs = require('fs');
const path = require('path');

class QuestionManager {
  constructor() {
    this.questionSets = this.loadQuestionSets();
  }

  // Load question sets from JSON files
  loadQuestionSets() {
    let EASY = [], MEDIUM = [], HARD = [];
    
    try {
      const rawE = fs.readFileSync(path.join(__dirname, '../questions_easy.json'), 'utf8');
      EASY = JSON.parse(rawE)?.questions || [];
    } catch (e) {
      console.error('Cannot load questions_easy.json:', e.message);
    }
    
    try {
      const rawM = fs.readFileSync(path.join(__dirname, '../questions_medium.json'), 'utf8');
      MEDIUM = JSON.parse(rawM)?.questions || [];
    } catch (e) {
      console.error('Cannot load questions_medium.json:', e.message);
    }
    
    try {
      const rawH = fs.readFileSync(path.join(__dirname, '../questions_hard.json'), 'utf8');
      HARD = JSON.parse(rawH)?.questions || [];
    } catch (e) {
      console.error('Cannot load questions_hard.json:', e.message);
    }
    
    return { EASY, MEDIUM, HARD };
  }

  // Pick random items from array
  pickRandom(arr, n) {
    const res = [];
    const used = new Set();
    const len = arr.length;
    
    if (len === 0) return res;
    
    for (let i = 0; i < n && i < len; i++) {
      let idx;
      do {
        idx = Math.floor(Math.random() * len);
      } while (used.has(idx));
      
      used.add(idx);
      res.push(arr[idx]);
    }
    
    return res;
  }

  // Select questions for a game (2 easy, 2 medium, 1 hard)
  selectQuestions() {
    const { EASY, MEDIUM, HARD } = this.questionSets;
    
    const easy = this.pickRandom(EASY, 2);
    const medium = this.pickRandom(MEDIUM, 2);
    const hard = this.pickRandom(HARD, 1);
    
    return [...easy, ...medium, ...hard];
  }

  // Get question by difficulty
  getQuestionsByDifficulty(difficulty, count = 1) {
    const questions = this.questionSets[difficulty.toUpperCase()] || [];
    return this.pickRandom(questions, count);
  }

  // Get random question from any difficulty
  getRandomQuestion() {
    const allQuestions = [
      ...this.questionSets.EASY,
      ...this.questionSets.MEDIUM,
      ...this.questionSets.HARD
    ];
    
    if (allQuestions.length === 0) return null;
    
    const randomIndex = Math.floor(Math.random() * allQuestions.length);
    return allQuestions[randomIndex];
  }

  // Get question counts by difficulty
  getQuestionCounts() {
    return {
      easy: this.questionSets.EASY.length,
      medium: this.questionSets.MEDIUM.length,
      hard: this.questionSets.HARD.length,
      total: this.questionSets.EASY.length + this.questionSets.MEDIUM.length + this.questionSets.HARD.length
    };
  }

  // Reload questions from files (useful for hot-reloading)
  reloadQuestions() {
    console.log('🔄 Reloading questions...');
    this.questionSets = this.loadQuestionSets();
    const counts = this.getQuestionCounts();
    console.log(`📚 Loaded ${counts.total} questions (Easy: ${counts.easy}, Medium: ${counts.medium}, Hard: ${counts.hard})`);
    return counts;
  }

  // Validate question format
  validateQuestion(question) {
    if (!question || typeof question !== 'object') {
      return { valid: false, error: 'Question must be an object' };
    }
    
    if (!question.question || typeof question.question !== 'string') {
      return { valid: false, error: 'Question must have a valid question text' };
    }
    
    if (!Array.isArray(question.options) || question.options.length < 2) {
      return { valid: false, error: 'Question must have at least 2 options' };
    }
    
    if (typeof question.correct !== 'number' || question.correct < 0 || question.correct >= question.options.length) {
      return { valid: false, error: 'Question must have a valid correct answer index' };
    }
    
    return { valid: true };
  }

  // Add custom question (for future extensibility)
  addCustomQuestion(difficulty, question) {
    const validation = this.validateQuestion(question);
    if (!validation.valid) {
      return { success: false, error: validation.error };
    }
    
    const difficultyKey = difficulty.toUpperCase();
    if (!this.questionSets[difficultyKey]) {
      return { success: false, error: 'Invalid difficulty level' };
    }
    
    this.questionSets[difficultyKey].push(question);
    return { success: true, question };
  }
}

module.exports = QuestionManager;