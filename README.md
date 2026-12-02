# codes-api

A minimal Node.js + Express REST API that answers coding questions using an AI model (xAI Grok primary with automatic Google Gemini fallback, or vice versa), designed to work cleanly from the terminal with `curl`.

> **Disclaimer:** This API returns AI-generated answers and code examples that may occasionally contain mistakes or outdated details. Always review and test generated code before using it in production.

## Project Structure

```text
.
├── .env.example
├── .gitignore
├── package.json
├── render.yaml
├── README.md
└── src
    ├── server.js
    ├── routes
    │   └── ask.js
    ├── services
    │   └── aiService.js
    └── middleware
        └── errorHandler.js
```

## Requirements

- Node.js `>=18` (uses built-in `fetch`)
- An API key for xAI Grok and/or Google Gemini

## Setup & Running Locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your local `.env` file from the example template:

   ```bash
   cp .env.example .env
   ```

3. Edit `.env` and add your API key(s) along with `AI_PROVIDER` (`grok` or `gemini`) and optional `AI_FALLBACK_PROVIDER`.

4. Start the server:

   ```bash
   npm start
   ```

   For development mode (`NODE_ENV=development`):

   ```bash
   npm run dev
   ```

The API listens on `http://localhost:3000` by default (or `PORT` from `.env`).

## Environment Variables

| Variable | Description | Default / Example |
| --- | --- | --- |
| `AI_PROVIDER` | Primary AI backend: `grok` or `gemini` | `grok` |
| `AI_FALLBACK_PROVIDER` | Optional backup AI backend if primary fails (`gemini`, `grok`, or empty) | `gemini` |
| `XAI_API_KEY` | xAI Grok API key (required when using `grok`) | `your_xai_api_key` |
| `GROK_MODEL` | Grok model ID | `grok-4.7` |
| `GEMINI_API_KEY` | Google Gemini API key (required when using `gemini`) | `your_gemini_api_key` |
| `GEMINI_MODEL` | Gemini model ID | `gemini-2.5-flash` |
| `PORT` | HTTP port for the Express server | `3000` |

### Automatic Primary + Fallback Behavior

When `AI_PROVIDER=grok` and `AI_FALLBACK_PROVIDER=gemini`, requests are sent to Grok first. If Grok fails (for example due to quota limits, rate limiting, network issues, or an upstream error), the API automatically retries the request using Gemini and returns `"provider": "gemini"` in the JSON response.

### Getting an API Key Safely

- **xAI Grok:** Create an API key in the [xAI Console](https://console.x.ai/), then set `XAI_API_KEY` in `.env` (locally) or in your hosting provider's environment settings.
- **Google Gemini:** Create an API key in [Google AI Studio](https://aistudio.google.com/apikey), then set `GEMINI_API_KEY` in `.env` (locally) or in your hosting provider's environment settings.

> **Security Note:** Never commit `.env` or any real API key to Git. `.gitignore` already excludes `.env` and `.env.*` (while keeping `.env.example`).

## API Endpoints

### `GET /`

Health check endpoint.

```bash
curl http://localhost:3000/
```

Response:

```json
{
  "status": "ok",
  "service": "AI Coding Questions API"
}
```

### `POST /ask`

Submits a coding question and returns an AI-generated explanation and example.

**Request Body (JSON):**

- `question` (string, required, non-empty after trimming, max 4000 characters)
- `language` (string, optional, defaults to `"JavaScript"`)
- `level` (string, optional, one of `"beginner"`, `"intermediate"`, `"advanced"`, defaults to `"beginner"`)

#### Plain-text response (recommended for terminal)

Pass `?format=text` or header `Accept: text/plain`:

```bash
curl -X POST "http://localhost:3000/ask?format=text" \
  -H "Content-Type: application/json" \
  -d '{"question":"What is a JavaScript closure?"}'
```

With optional `language` and `level` using `Accept: text/plain`:

```bash
curl -X POST "http://localhost:3000/ask" \
  -H "Content-Type: application/json" \
  -H "Accept: text/plain" \
  -d '{"question":"Explain async/await vs Promises","language":"TypeScript","level":"intermediate"}'
```

#### JSON response (default)

```bash
curl -X POST "http://localhost:3000/ask" \
  -H "Content-Type: application/json" \
  -d '{"question":"What is a JavaScript closure?"}'
```

Example JSON response:

```json
{
  "provider": "grok",
  "question": "What is a JavaScript closure?",
  "answer": "..."
}
```

## Deploying on Render

1. Connect this repository to Render using `render.yaml` (or as a Node Web Service).
2. In the Render dashboard, open **Environment** for the service and set:
   - `AI_PROVIDER` (`grok` or `gemini`)
   - `AI_FALLBACK_PROVIDER` (`gemini` or `grok`)
   - `XAI_API_KEY` (if using Grok)
   - `GROK_MODEL` (e.g. `grok-4.7`)
   - `GEMINI_API_KEY` (if using Gemini)
   - `GEMINI_MODEL` (e.g. `gemini-2.5-flash`)
3. Render builds with `npm install` and starts with `npm start`.
