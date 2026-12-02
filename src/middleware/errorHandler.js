const { sanitizeMessage } = require('../services/aiService');

/**
 * Determines whether the client requested a plain-text response.
 *
 * @param {import('express').Request} req
 * @returns {boolean}
 */
function wantsPlainText(req) {
  const acceptHeader = req.get('Accept') || '';
  const formatQuery = req.query ? req.query.format : undefined;
  return acceptHeader.includes('text/plain') || formatQuery === 'text';
}

/**
 * Global Express error-handling middleware.
 * Formats errors as JSON by default, or plain text when requested.
 * Never exposes stack traces or API credentials.
 *
 * @param {Error & { status?: number, statusCode?: number, type?: string }} err
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} _next
 */
function errorHandler(err, req, res, _next) {
  let status = err.status || err.statusCode || 500;
  let clientMessage;

  if (err.type === 'entity.parse.failed') {
    status = 400;
    clientMessage = 'Invalid JSON request body.';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    clientMessage = 'Request body exceeds the 1 MB limit.';
  } else if (err.status || err.statusCode) {
    clientMessage = sanitizeMessage(err.message || 'Request failed.');
  } else {
    status = 500;
    clientMessage = 'Internal server error.';
  }

  const logMessage = sanitizeMessage(err.message || clientMessage);
  console.error(`[Error] ${status} ${req.method} ${req.originalUrl}: ${logMessage}`);

  if (res.headersSent) {
    return;
  }

  if (wantsPlainText(req)) {
    return res.status(status).type('text/plain').send(`Error: ${clientMessage}`);
  }

  return res.status(status).json({ error: clientMessage });
}

module.exports = {
  errorHandler,
  wantsPlainText
};
