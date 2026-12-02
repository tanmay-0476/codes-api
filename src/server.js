require('dotenv').config();

const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const askRouter = require('./routes/ask');
const { errorHandler, wantsPlainText } = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 3000;

app.set('trust proxy', 1);

app.use(cors());
app.use(express.json({ limit: '1mb' }));

/**
 * Rate limiter applied only to /ask (20 requests per 15 minutes per IP).
 */
const askLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    const message = 'Too many requests. Please try again later.';
    if (wantsPlainText(req)) {
      return res.status(429).type('text/plain').send(`Error: ${message}`);
    }
    return res.status(429).json({ error: message });
  }
});

/**
 * Optional Bearer token authentication for /ask when API_ACCESS_TOKEN is set.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
function requireAccessToken(req, res, next) {
  const expectedToken = (process.env.API_ACCESS_TOKEN || '').trim();
  if (!expectedToken) {
    return next();
  }

  const authHeader = req.get('Authorization') || '';
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const providedToken = match ? match[1].trim() : '';

  const expectedBuf = Buffer.from(expectedToken, 'utf8');
  const providedBuf = Buffer.from(providedToken, 'utf8');

  const isValid =
    providedBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(providedBuf, expectedBuf);

  if (!isValid) {
    const message = 'Unauthorized. Valid Bearer token required.';
    if (wantsPlainText(req)) {
      return res.status(401).type('text/plain').send(`Error: ${message}`);
    }
    return res.status(401).json({ error: message });
  }

  return next();
}

// Health check (unprotected and not rate-limited)
app.get('/', (req, res) => {
  res.json({
    status: 'ok',
    service: 'AI Coding Questions API'
  });
});

// Coding question AI route
app.use('/ask', askLimiter, requireAccessToken, askRouter);

// 404 handler for unknown routes
app.use((req, res) => {
  if (wantsPlainText(req)) {
    return res.status(404).type('text/plain').send('Error: Route not found.');
  }
  return res.status(404).json({ error: 'Route not found.' });
});

// Global error handler
app.use(errorHandler);

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`AI Coding Questions API listening on http://localhost:${PORT}`);
    if (!(process.env.API_ACCESS_TOKEN || '').trim()) {
      console.warn(
        '[Warning] API_ACCESS_TOKEN is not set. /ask is unprotected; set API_ACCESS_TOKEN before public deployment.'
      );
    }
  });
}

module.exports = app;
