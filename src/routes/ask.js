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
 * POST /ask
 * Accepts a coding question and returns an AI-generated answer in JSON or plain text.
 */
router.post('/', async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? req.body
      : {};

    if (typeof body.question !== 'string') {
      throw badRequest('Field "question" is required and must be a non-empty string.');
    }

    const question = body.question.trim();
    if (!question) {
      throw badRequest('Field "question" is required and must be a non-empty string.');
    }

    if (question.length > MAX_QUESTION_LENGTH) {
      throw badRequest(`Field "question" must be at most ${MAX_QUESTION_LENGTH} characters.`);
    }

    let language = 'JavaScript';
    if (body.language !== undefined) {
      if (typeof body.language !== 'string' || !body.language.trim()) {
        throw badRequest('Field "language" must be a non-empty string when provided.');
      }
      language = body.language.trim();
    }

    let level = 'beginner';
    if (body.level !== undefined) {
      if (typeof body.level !== 'string' || !ALLOWED_LEVELS.has(body.level.trim())) {
        throw badRequest('Field "level" must be one of: beginner, intermediate, advanced.');
      }
      level = body.level.trim();
    }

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
