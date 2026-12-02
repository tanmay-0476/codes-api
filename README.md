# codes-api

A minimal Node.js + Express REST API that answers coding questions using AI models — defaulting to **Groq** (`AI_PROVIDER=groq`) with automatic **Google Gemini** fallback (`AI_FALLBACK_PROVIDER=gemini`), plus optional **xAI Grok** support — designed to work cleanly from the terminal with `curl`.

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
- API key(s) for Groq, Google Gemini, and/or xAI Grok

## Providers & Key Formats

Be careful not to confuse **Groq** with **xAI Grok** — they are separate services with different endpoints and key prefixes:

- **Groq** ([https://console.groq.com](https://console.groq.com) | API: `https://api.groq.com`):
  - Keys start with `gsk_`
  - Configured with `GROQ_API_KEY` and `GROQ_MODEL` (default `openai/gpt-oss-120b`)
- **xAI Grok** ([https://console.x.ai](https://console.x.ai) | API: `https://api.x.ai`):
  - Keys start with `xai-`
  - Configured with `XAI_API_KEY` and `GROK_MODEL` (default `grok-4.7`)
- **Google Gemini** ([https://aistudio.google.com/apikey](https://aistudio.google.com/apikey)):
  - Keys start with `AIza`
  - Configured with `GEMINI_API_KEY` and `GEMINI_MODEL` (default `gemini-3.5-flash-lite`)

## Setup & Running Locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Create your local `.env` file from the example template:

   ```bash
   cp .env.example .env
   ```

3. Edit `.env` and add your real API key(s) (`GROQ_API_KEY`, `GEMINI_API_KEY`, and optionally `API_ACCESS_TOKEN`).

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
| `AI_PROVIDER` | Primary AI provider: `groq`, `grok`, or `gemini` | `groq` |
| `AI_FALLBACK_PROVIDER` | Backup provider on primary failure: `groq`, `grok`, `gemini`, or `none` | `gemini` |
| `GROQ_API_KEY` | Groq API key (`gsk_...`) | `your_groq_api_key` |
| `GROQ_MODEL` | Groq model ID | `openai/gpt-oss-120b` |
| `GEMINI_API_KEY` | Google Gemini API key (`AIza...`) | `your_gemini_api_key` |
| `GEMINI_MODEL` | Gemini model ID | `gemini-3.5-flash-lite` |
| `XAI_API_KEY` | xAI Grok API key (`xai-...`, optional) | `your_xai_api_key` |
| `GROK_MODEL` | xAI Grok model ID | `grok-4.7` |
| `API_ACCESS_TOKEN` | Optional Bearer token required for `/ask` when set | _(unset locally)_ |
| `PORT` | HTTP port for the Express server | `3000` |

> **Security Note:** Never commit `.env` or any real API key to Git. `.gitignore` excludes `.env` and `.env.*` while keeping `.env.example`.

## Primary & Fallback Behavior

- `AI_PROVIDER` selects the primary provider (`groq` by default).
- `AI_FALLBACK_PROVIDER` selects the backup provider (`gemini` by default). Set `AI_FALLBACK_PROVIDER=none` to disable fallback.
- If the primary provider fails (e.g. rate limit / HTTP 429, quota exhaustion, timeout, 5xx, or network error), the API automatically retries the exact same `question`, `language`, and `level` on the fallback provider.
- The JSON response indicates which provider answered and whether fallback was used (`"fallbackUsed": true` or `false`).

## Rate Limiting & Optional Access Token

- `POST /ask` is rate-limited to **20 requests per 15 minutes per IP** (returns HTTP `429` when exceeded). `GET /` is not rate-limited.
- If `API_ACCESS_TOKEN` is set, requests to `/ask` must include `Authorization: Bearer <API_ACCESS_TOKEN>` (missing or invalid tokens return HTTP `401`). If unset, `/ask` allows unauthenticated requests and logs a startup warning.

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

### `GET /ask` (Quick Terminal Shortcut)

Returns plain text by default (or JSON with `?format=json`).

```bash
curl -G "http://localhost:3000/ask" --data-urlencode "q=What is a JavaScript closure?"
```

Or add a one-line function to `~/.zshrc`:

```zsh
ask() { curl -sG "http://localhost:3000/ask" --data-urlencode "q=$*"; echo; }
```

### `POST /ask`

Submits a coding question and returns an AI-generated explanation and example.

**Request Body (JSON):**

- `question` (string, required, non-empty after trimming, max 4000 characters)
- `language` (string, optional, defaults to `"JavaScript"`)
- `level` (string, optional, one of `"beginner"`, `"intermediate"`, `"advanced"`, defaults to `"beginner"`)

#### JSON response (default)

```bash
curl -X POST "http://localhost:3000/ask" \
  -H "Content-Type: application/json" \
  -d '{"question":"What is a JavaScript closure?"}'
```

Example JSON response when Groq succeeds:

```json
{
  "provider": "groq",
  "fallbackUsed": false,
  "question": "What is a JavaScript closure?",
  "answer": "..."
}
```

Example JSON response when Groq failed and Gemini fallback answered:

```json
{
  "provider": "gemini",
  "fallbackUsed": true,
  "question": "What is a JavaScript closure?",
  "answer": "..."
}
```

#### Plain-text response (recommended for terminal)

Pass `?format=text` or header `Accept: text/plain`:

```bash
curl -X POST "http://localhost:3000/ask?format=text" \
  -H "Content-Type: application/json" \
  -d '{"question":"What is a JavaScript closure?"}'
```

#### With optional `language` and `level`

```bash
curl -X POST "http://localhost:3000/ask" \
  -H "Content-Type: application/json" \
  -d '{"question":"Explain async/await vs Promises","language":"TypeScript","level":"intermediate"}'
```

If `API_ACCESS_TOKEN` is enabled, include `-H "Authorization: Bearer YOUR_API_ACCESS_TOKEN"`.

## Deploying on Render

1. Connect this repository to Render using `render.yaml` (or as a Node Web Service).
2. In the Render dashboard, open **Environment** for the service and set:
   - `AI_PROVIDER=groq`
   - `AI_FALLBACK_PROVIDER=gemini`
   - `GROQ_API_KEY` (your `gsk_...` key)
   - `GROQ_MODEL=openai/gpt-oss-120b`
   - `GEMINI_API_KEY` (your `AIza...` key)
   - `GEMINI_MODEL=gemini-3.5-flash-lite`
   - `API_ACCESS_TOKEN` (recommended before public deployment)
3. Render builds with `npm install` and starts with `npm start`.
