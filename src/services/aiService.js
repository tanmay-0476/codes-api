const GROQ_DEFAULT_MODEL = 'openai/gpt-oss-120b';
const GEMINI_DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const GROK_DEFAULT_MODEL = 'grok-4.7';
const REQUEST_TIMEOUT_MS = 30000;

const SUPPORTED_PROVIDERS = new Set(['groq', 'grok', 'gemini']);

const PROVIDER_DISPLAY_NAMES = {
  groq: 'Groq',
  grok: 'xAI Grok',
  gemini: 'Gemini'
};

/**
 * Creates an Error instance with an HTTP status code.
 *
 * @param {number} status - HTTP status code
 * @param {string} message - Error message
 * @returns {Error}
 */
function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

/**
 * Redacts configured API keys, access tokens, and common key patterns
 * from any error string before logging or returning to clients.
 *
 * @param {string} message
 * @returns {string}
 */
function sanitizeMessage(message) {
  let safe = String(message || 'Unexpected AI service error.');
  const secrets = [
    process.env.GROQ_API_KEY,
    process.env.GEMINI_API_KEY,
    process.env.XAI_API_KEY,
    process.env.API_ACCESS_TOKEN
  ]
    .map((val) => (val || '').trim())
    .filter(Boolean);

  for (const secret of secrets) {
    safe = safe.split(secret).join('[REDACTED]');
  }

  safe = safe
    .replace(/\b(gsk_|xai-|AIza)[A-Za-z0-9._-]{8,}\b/g, '[REDACTED]')
    .replace(/\bAQ\.[A-Za-z0-9._-]{8,}\b/g, '[REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]+\b/gi, 'Bearer [REDACTED]');

  return safe;
}

/**
 * Resolves and validates the primary AI provider from AI_PROVIDER.
 * Defaults to 'groq' when unset.
 *
 * @returns {'groq'|'grok'|'gemini'}
 */
function getConfiguredProvider() {
  const raw = (process.env.AI_PROVIDER || '').trim().toLowerCase();
  const provider = raw || 'groq';

  if (!SUPPORTED_PROVIDERS.has(provider)) {
    throw createHttpError(500, "Unsupported AI_PROVIDER. Use 'groq', 'grok', or 'gemini'.");
  }

  return provider;
}

/**
 * Resolves and validates the fallback AI provider from AI_FALLBACK_PROVIDER.
 * Defaults to 'gemini' when unset; returns null when set to 'none' or matching primary.
 *
 * @param {'groq'|'grok'|'gemini'} primaryProvider
 * @returns {'groq'|'grok'|'gemini'|null}
 */
function getFallbackProvider(primaryProvider) {
  const raw = (process.env.AI_FALLBACK_PROVIDER || '').trim().toLowerCase();
  const fallback = raw || 'gemini';

  if (fallback === 'none') {
    return null;
  }

  if (!SUPPORTED_PROVIDERS.has(fallback)) {
    throw createHttpError(
      500,
      "Unsupported AI_FALLBACK_PROVIDER. Use 'groq', 'grok', 'gemini', or 'none'."
    );
  }

  if (fallback === primaryProvider) {
    return null;
  }

  return fallback;
}

/**
 * Builds the system prompt for the coding tutor.
 *
 * @param {string} language
 * @param {string} level
 * @returns {string}
 */
function buildSystemPrompt(language, level) {
  return [
    'You are an expert coding tutor.',
    '',
    'Follow these rules:',
    '1. Explain the concept clearly and concisely.',
    '2. Use the requested programming language unless the question clearly requires another language.',
    '3. Provide a correct, runnable code example when appropriate.',
    '4. Add short comments only where they improve understanding.',
    '5. Explain the time and space complexity when relevant.',
    '6. Mention common mistakes or edge cases when useful.',
    '7. Do not invent APIs, libraries, or syntax.',
    '8. If the question is ambiguous, state your assumption and answer the most likely interpretation.',
    '9. Format the response for a terminal: use clear headings, short paragraphs, and fenced code blocks.',
    '',
    `The user’s skill level is: ${level}.`,
    `The preferred programming language is: ${language}.`
  ].join('\n');
}

/**
 * Shared helper for OpenAI-compatible chat completions APIs (Groq and xAI Grok).
 *
 * @param {Object} config
 * @param {string} config.providerLabel
 * @param {string} config.url
 * @param {string} config.apiKey
 * @param {string} config.missingKeyVar
 * @param {string} config.model
 * @param {string} config.question
 * @param {string} config.systemPrompt
 * @returns {Promise<string>}
 */
async function callOpenAICompatible({
  providerLabel,
  url,
  apiKey,
  missingKeyVar,
  model,
  question,
  systemPrompt
}) {
  if (!apiKey) {
    throw createHttpError(500, `Missing ${missingKeyVar} environment variable.`);
  }

  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: question }
        ],
        temperature: 0.3
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (err) {
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw createHttpError(504, `${providerLabel} API request timed out.`);
    }
    throw createHttpError(502, `Failed to reach ${providerLabel} API: ${sanitizeMessage(err?.message)}`);
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const providerMessage = sanitizeMessage(
      data?.error?.message || data?.error || response.statusText || `${providerLabel} API request failed.`
    );
    const status = response.status === 429 ? 429 : 502;
    throw createHttpError(status, `${providerLabel} API error (${response.status}): ${providerMessage}`);
  }

  const content = data?.choices?.[0]?.message?.content;
  const text = typeof content === 'string' ? content.trim() : '';

  if (!text) {
    throw createHttpError(502, `${providerLabel} API returned an unexpected or empty response.`);
  }

  return text;
}

/**
 * Sends a coding question to the Groq OpenAI-compatible API.
 *
 * @param {string} question
 * @param {string} systemPrompt
 * @returns {Promise<string>}
 */
function callGroq(question, systemPrompt) {
  return callOpenAICompatible({
    providerLabel: 'Groq',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    apiKey: (process.env.GROQ_API_KEY || '').trim(),
    missingKeyVar: 'GROQ_API_KEY',
    model: (process.env.GROQ_MODEL || GROQ_DEFAULT_MODEL).trim(),
    question,
    systemPrompt
  });
}

/**
 * Sends a coding question to the xAI Grok chat completions API.
 *
 * @param {string} question
 * @param {string} systemPrompt
 * @returns {Promise<string>}
 */
function callGrok(question, systemPrompt) {
  return callOpenAICompatible({
    providerLabel: 'Grok',
    url: 'https://api.x.ai/v1/chat/completions',
    apiKey: (process.env.XAI_API_KEY || '').trim(),
    missingKeyVar: 'XAI_API_KEY',
    model: (process.env.GROK_MODEL || GROK_DEFAULT_MODEL).trim(),
    question,
    systemPrompt
  });
}

/**
 * Sends a coding question to the Google Gemini REST API.
 *
 * @param {string} question
 * @param {string} systemPrompt
 * @returns {Promise<string>}
 */
async function callGemini(question, systemPrompt) {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw createHttpError(500, 'Missing GEMINI_API_KEY environment variable.');
  }

  const model = (process.env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL).trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: question }]
          }
        ]
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (err) {
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw createHttpError(504, 'Gemini API request timed out.');
    }
    throw createHttpError(502, `Failed to reach Gemini API: ${sanitizeMessage(err?.message)}`);
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const providerMessage = sanitizeMessage(
      data?.error?.message || response.statusText || 'Gemini API request failed.'
    );
    const status = response.status === 429 ? 429 : 502;
    throw createHttpError(status, `Gemini API error (${response.status}): ${providerMessage}`);
  }

  const parts = data?.candidates?.[0]?.content?.parts;
  const text = Array.isArray(parts)
    ? parts
        .map((part) => (typeof part?.text === 'string' ? part.text : ''))
        .join('')
        .trim()
    : '';

  if (!text) {
    throw createHttpError(502, 'Gemini API did not return any answer text.');
  }

  return text;
}

/**
 * Dispatches a coding question to a specific provider.
 *
 * @param {'groq'|'grok'|'gemini'} provider
 * @param {string} question
 * @param {string} systemPrompt
 * @returns {Promise<string>}
 */
function callProvider(provider, question, systemPrompt) {
  if (provider === 'groq') {
    return callGroq(question, systemPrompt);
  }
  if (provider === 'gemini') {
    return callGemini(question, systemPrompt);
  }
  return callGrok(question, systemPrompt);
}

/**
 * Answers a coding question using the primary AI provider, falling back to
 * AI_FALLBACK_PROVIDER if configured and the primary provider fails.
 *
 * @param {string} question - Non-empty coding question
 * @param {Object} [options]
 * @param {string} [options.language='JavaScript'] - Preferred programming language
 * @param {string} [options.level='beginner'] - User skill level
 * @returns {Promise<{ provider: 'groq'|'grok'|'gemini', fallbackUsed: boolean, answer: string }>}
 */
async function askAIWithProvider(question, options = {}) {
  if (typeof question !== 'string' || !question.trim()) {
    throw createHttpError(400, 'Question must be a non-empty string.');
  }

  const normalizedQuestion = question.trim();
  const language =
    typeof options.language === 'string' && options.language.trim()
      ? options.language.trim()
      : 'JavaScript';
  const level =
    typeof options.level === 'string' && options.level.trim()
      ? options.level.trim()
      : 'beginner';

  const primaryProvider = getConfiguredProvider();
  const fallbackProvider = getFallbackProvider(primaryProvider);
  const systemPrompt = buildSystemPrompt(language, level);

  try {
    const answer = await callProvider(primaryProvider, normalizedQuestion, systemPrompt);
    return {
      provider: primaryProvider,
      fallbackUsed: false,
      answer
    };
  } catch (primaryErr) {
    if (!fallbackProvider) {
      throw primaryErr;
    }

    const safePrimaryMsg = sanitizeMessage(primaryErr.message);
    const fallbackLabel = PROVIDER_DISPLAY_NAMES[fallbackProvider] || fallbackProvider;
    console.warn(
      `Primary AI provider (${primaryProvider}) failed; falling back to ${fallbackLabel}. Reason: ${safePrimaryMsg}`
    );

    try {
      const answer = await callProvider(fallbackProvider, normalizedQuestion, systemPrompt);
      return {
        provider: fallbackProvider,
        fallbackUsed: true,
        answer
      };
    } catch (fallbackErr) {
      const safeFallbackMsg = sanitizeMessage(fallbackErr.message);
      const status = fallbackErr.status || primaryErr.status || 502;
      throw createHttpError(
        status,
        `Primary provider (${primaryProvider}) failed: ${safePrimaryMsg} Fallback provider (${fallbackProvider}) failed: ${safeFallbackMsg}`
      );
    }
  }
}

/**
 * Answers a coding question using the configured AI provider(s).
 *
 * @param {string} question - Non-empty coding question
 * @param {Object} [options]
 * @param {string} [options.language='JavaScript'] - Preferred programming language
 * @param {string} [options.level='beginner'] - User skill level
 * @returns {Promise<string>} Generated answer text
 */
async function askAI(question, options = {}) {
  const { answer } = await askAIWithProvider(question, options);
  return answer;
}

module.exports = {
  askAI,
  askAIWithProvider,
  getConfiguredProvider,
  getFallbackProvider,
  sanitizeMessage
};
