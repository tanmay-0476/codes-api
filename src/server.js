const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');

const questionService = require('./questionService');

// ============================================================
// HELPER: Format question as plain text for terminal output
// ============================================================

/**
 * Converts a question object into a human-readable plain text format.
 * Designed for terminal usage with curl - no JSON escaping, proper indentation.
 * 
 * @param {Object} question - Question object with id, title, and codes
 * @returns {string} Formatted plain text output
 */
function formatQuestionAsPlainText(question) {
  const separator = '------------------------------------';
  let output = `# ${question.title}\n\n${separator}\n`;

  // Loop through all code files and format them
  for (const [filename, code] of Object.entries(question.codes)) {
    output += `\n[File: ${filename}]\n`;
    output += code;
    output += `\n\n${separator}\n`;
  }

  return output;
}

/**
 * Formats an array of title objects as a numbered plain text list.
 * Output: "1. Title One\n2. Title Two\n..."
 * 
 * @param {Array} titles - Array of {id, title} objects
 * @returns {string} Formatted plain text list
 */
function formatTitlesAsPlainText(titles) {
  if (!titles || titles.length === 0) {
    return 'No questions available';
  }
  return titles.map(q => `${q.id}. ${q.title}`).join('\n');
}

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json({ limit: '1mb' }));

// Health check
app.get('/', (req, res) => {
  res.json({ status: 'ok', message: 'Questions API is running' });
});

// Routes

// Existing route: Returns all questions with full data (id, title, codes)
app.get('/questions', (req, res) => {
  const questions = questionService.getAllQuestions();
  res.json(questions);
});

// ============================================================
// PROGRESSIVE-FETCH ROUTES (Lightweight for terminal usage)
// ============================================================

/**
 * GET /questions/title
 * Returns all question titles without the codes field.
 * Useful for listing questions in terminal without noise.
 * 
 * Content Negotiation:
 * - Default: JSON response [{ id, title }, ...]
 * - Accept: text/plain OR ?format=text: Numbered list
 */
app.get('/questions/title', (req, res) => {
  const titles = questionService.getAllQuestionTitles();

  // Determine if plain text response is requested
  const acceptHeader = req.get('Accept') || '';
  const formatQuery = req.query.format;
  const wantsPlainText = acceptHeader.includes('text/plain') || formatQuery === 'text';

  if (wantsPlainText) {
    const formattedOutput = formatTitlesAsPlainText(titles);
    return res.type('text/plain').send(formattedOutput);
  }

  res.json(titles);
});

/**
 * GET /questions/title/:id
 * Returns a single question's id and title without codes.
 * Response: { id, title }
 */
app.get('/questions/title/:id', (req, res) => {
  const title = questionService.getQuestionTitleById(req.params.id);
  if (!title) return res.status(404).json({ message: 'Question not found' });
  res.json(title);
});

/**
 * GET /questions/title/:id/code
 * Returns the full question object including codes.
 * 
 * Content Negotiation:
 * - Default: JSON response (application/json)
 * - Accept: text/plain OR ?format=text: Returns human-readable plain text
 * 
 * Response (JSON): { id, title, codes }
 * Response (text): Formatted multi-line code output for terminal
 */
app.get('/questions/title/:id/code', (req, res) => {
  const question = questionService.getQuestionById(req.params.id);

  // Determine if plain text response is requested
  const acceptHeader = req.get('Accept') || '';
  const formatQuery = req.query.format;
  const wantsPlainText = acceptHeader.includes('text/plain') || formatQuery === 'text';

  // Handle 404 with appropriate format
  if (!question) {
    if (wantsPlainText) {
      return res.status(404).type('text/plain').send('Question not found');
    }
    return res.status(404).json({ message: 'Question not found' });
  }

  // Return plain text if requested, otherwise JSON
  if (wantsPlainText) {
    const formattedOutput = formatQuestionAsPlainText(question);
    return res.type('text/plain').send(formattedOutput);
  }

  res.json(question);
});


app.get('/questions/:id', (req, res) => {
  const question = questionService.getQuestionById(req.params.id);
  if (!question) return res.status(404).json({ error: 'Not found' });
  res.json(question);
});

app.post('/questions', (req, res) => {
  try {
    const created = questionService.addQuestion(req.body);
    res.status(201).json(created);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message || 'Error creating question' });
  }
});

app.put('/questions/:id', (req, res) => {
  try {
    const updated = questionService.updateQuestion(req.params.id, req.body);
    res.json(updated);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message || 'Error updating question' });
  }
});

app.delete('/questions/:id', (req, res) => {
  try {
    const removed = questionService.deleteQuestion(req.params.id);
    res.json(removed);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message || 'Error deleting question' });
  }
});

// Serve the data file statically for convenience (read-only)
app.use('/data', express.static(path.join(__dirname, '..', 'questions.json')));

app.listen(PORT, () => {
  console.log(`Questions API listening on http://localhost:${PORT}`);
});

