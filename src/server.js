require('dotenv').config();

const express = require('express');
const cors = require('cors');
const askRouter = require('./routes/ask');
const { errorHandler, wantsPlainText } = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'AI Coding Questions API'
  });
});

// Coding question AI route
app.use('/ask', askRouter);

// 404 handler for unknown routes
app.use((req, res) => {
  if (wantsPlainText(req)) {
    return res.status(404).type('text/plain').send('Error: Route not found.');
  }
  return res.status(404).json({ error: 'Route not found.' });
});

// Global error handler
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`AI Coding Questions API listening on http://localhost:${PORT}`);
});
