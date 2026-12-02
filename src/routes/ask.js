const express = require('express');
const { askAIWithProvider } = require('../services/aiService');
const { wantsPlainText } = require('../middleware/errorHandler');

const router = express.Router();

const MAX_QUESTION_LENGTH = 4000;
const ALLOWED_LEVELS = new Set(['beginner', 'intermediate', 'advanced']);

/**
 * Creates a 400 validation error.
 *
 * @param {string} message
 * @returns {Error}
 */
function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

/**
 * Validates and normalizes question, language, and level inputs.
 *
 * @param {Object} input
 * @returns {{ question: string, language: string, level: string }}
 */
function validateAskInput(input) {
  const rawQuestion = input.question;
  if (typeof rawQuestion !== 'string' || !rawQuestion.trim()) {
    throw badRequest('Field "question" is required and must be a non-empty string.');
  }

  const question = rawQuestion.trim();
  if (question.length > MAX_QUESTION_LENGTH) {
    throw badRequest(`Field "question" must be at most ${MAX_QUESTION_LENGTH} characters.`);
  }

  let language = 'JavaScript';
  if (input.language !== undefined) {
    if (typeof input.language !== 'string' || !input.language.trim()) {
      throw badRequest('Field "language" must be a non-empty string when provided.');
    }
    language = input.language.trim();
  }

  let level = 'beginner';
  if (input.level !== undefined) {
    if (typeof input.level !== 'string' || !ALLOWED_LEVELS.has(input.level.trim())) {
      throw badRequest('Field "level" must be one of: beginner, intermediate, advanced.');
    }
    level = input.level.trim();
  }

  return { question, language, level };
}

/**
 * GET /ask?q=...
 * Terminal-friendly shortcut returning plain text by default (or JSON with ?format=json).
 */
router.get('/', async (req, res, next) => {
  try {
    const rawQuestion = req.query.q !== undefined ? req.query.q : req.query.question;
    const rawLanguage = req.query.language !== undefined ? req.query.language : req.query.lang;
    const { question, language, level } = validateAskInput({
      question: rawQuestion,
      language: rawLanguage,
      level: req.query.level
    });

    const { provider, fallbackUsed, answer } = await askAIWithProvider(question, {
      language,
      level
    });

    const acceptHeader = req.get('Accept') || '';
    const wantsJson =
      req.query.format === 'json' ||
      (req.query.format !== 'text' && acceptHeader.includes('application/json'));

    if (wantsJson) {
      return res.json({
        provider,
        fallbackUsed,
        question,
        answer
      });
    }

    return res.type('text/plain').send(answer);
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /ask
 * Accepts a coding question in JSON and returns JSON by default (or plain text if requested).
 */
router.post('/', async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? req.body
      : {};

    const { question, language, level } = validateAskInput(body);

    const { provider, fallbackUsed, answer } = await askAIWithProvider(question, {
      language,
      level
    });

    if (wantsPlainText(req)) {
      return res.type('text/plain').send(answer);
    }

    return res.json({
      provider,
      fallbackUsed,
      question,
      answer
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
