# Environment Variables Guide

This guide documents all environment variables used by the easyjob Standalone AI CV Builder backend and frontend.

> **Security notice:** Never commit `.env` files, API keys, database passwords, or `JWT_SECRET` values to source control. Use `.env.example` as a template and configure production secrets through your hosting provider's secret manager (Render / Vercel).

---

## Backend Environment Variables (`backend/.env`)

Template: [backend/.env.example](../backend/.env.example)

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `5000` | TCP port for the Express API server. |
| `NODE_ENV` | Recommended | `development` | Set to `production` in deployed environments. Enables `trust proxy`, enforces strict CORS origin checks, enforces `JWT_SECRET` length `>= 32`, and requires certificate-verified PostgreSQL TLS. |
| `CLIENT_URL` | Yes | `http://localhost:5173` (dev only) | Allowed browser origin(s) for CORS. Supports a single origin or a comma-separated list (for example, `https://app.example.com`). In production, leaving this unset rejects cross-origin browser requests. |
| `DATABASE_URL` | Yes | — | PostgreSQL connection URI (`postgresql://USER:PASSWORD@HOST:5432/DATABASE`). Do not append `sslmode=no-verify` or `ssl=0`; `db.js` strips insecure SSL query overrides. |
| `DATABASE_SSL` | Conditional | `false` | Set to `"true"` in local development if connecting to a PostgreSQL server that requires TLS. In `NODE_ENV=production`, verified TLS (`rejectUnauthorized: true`) is always enforced regardless of `DATABASE_SSL`. |
| `DATABASE_CA_CERT` | Optional | — | PEM-encoded root CA certificate for private/managed PostgreSQL TLS verification (supports literal `\n` escapes). |
| `JWT_SECRET` | Yes | — | HMAC-SHA256 (`HS256`) signing secret for user session tokens. Must not be a placeholder value and must be at least 32 characters in production. |
| `JWT_EXPIRES_IN` | No | `7d` | Token lifetime passed to `jsonwebtoken` (for example, `7d`, `12h`). |
| `GEMINI_API_KEY` | For AI features | — | Google Gemini API key used exclusively on the backend (`backend/src/gemini.js`). Non-AI features (auth, CV CRUD, deterministic ATS scoring, PDF export, Creation Studio CRUD) work without it. |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Gemini model ID used for Writing Studio, uploaded-resume ATS structuring, Career Roadmap generation, and Interview Prep. |
| `GEMINI_TIMEOUT_MS` | No | `25000` | Request timeout in milliseconds for outbound Gemini API calls before returning `504`. |

---

## Frontend Environment Variables (`frontend/.env`)

Template: [frontend/.env.example](../frontend/.env.example)

| Variable | Required | Default | Description |
|---|---|---|---|
| `VITE_API_URL` | Yes | `http://localhost:5000/api` | Base URL of the backend Express API (must end in `/api` and match the deployed backend origin). |

> **Frontend Secret Policy:** Never place `GEMINI_API_KEY`, `JWT_SECRET`, or `DATABASE_URL` in `frontend/.env` or any `VITE_*` variable. All `VITE_*` variables are embedded into the public client bundle at build time.
