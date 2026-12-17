# Security Report

## 1. Security Controls Implemented & Verified

| Area | Implementation | Status |
|---|---|---|
| **Password Hashing** | `bcryptjs` with cost factor `12` (`backend/src/auth.js`). Server-side password complexity enforced (min 8 chars, upper, lower, digit) + `termsAccepted: true`. | **Verified** |
| **JWT Authentication** | `HS256` explicitly pinned on `jwt.sign` and `jwt.verify`; rejects missing, malformed, expired, and non-UUID `sub` claims (`401`). Placeholder `JWT_SECRET` values are rejected; production requires `>= 32` characters. | **Verified** |
| **Authorization & Ownership** | All resume, ATS, career roadmap, interview session, and Creation Studio project queries filter strictly by `user_id = req.user.sub` and validate UUID route params (`404` on invalid UUIDs). | **Verified** |
| **PostgreSQL TLS** | `db.js` and `database-check.mjs` share `createPoolConfig()`. Production (`NODE_ENV=production`) always enforces `{ rejectUnauthorized: true }`. Insecure URL parameters (`sslmode=no-verify`, `ssl=0`) are stripped in all environments. Optional `DATABASE_CA_CERT` supported. | **Verified** |
| **Gemini API Key Protection** | `GEMINI_API_KEY` is read exclusively in `backend/src/gemini.js`. Frontend has zero API keys or direct Gemini calls. | **Verified** |
| **File Upload Validation** | `ats.js` uses `multer.memoryStorage()` (8 MB limit, 1 file), `path.extname()` + MIME allowlist, magic-byte inspection (`%PDF-` / `PK\x03\x04`), `path.basename()` sanitization, and safe `400`/`413`/`415`/`422` handling. | **Verified** |
| **CORS & Security Headers** | `helmet()` enabled; CORS enforces exact normalized origin allowlist (`CLIENT_URL`, comma-separated support) with no wildcard fallback and explicit methods/headers (`403` on untrusted origins). | **Verified** |
| **Rate Limiting & Proxy Trust** | `app.set('trust proxy', 1)` in production. Three `express-rate-limit` tiers: `/api` (`300`/15m), `/api/auth/register` & `/api/auth/login` (`30`/15m), AI & upload endpoints (`40`/15m). | **Verified** |
| **AI Grounding & Prompt Safety** | `ai.js`, `ats.js`, `interviews.js`, and `career.js` enforce Zod output schemas and reject/strip unsupported numbers, percentages, and skills not found in candidate evidence. | **Verified** |
| **Error Handling & Secret Hygiene** | Malformed JSON returns `400`; DB/server errors return generic messages without stack traces. `.gitignore` excludes `.env` and `.env.*` (except `!.env.example`). | **Verified** |

---

## 2. Residual Security Considerations (Documented)

1. **Client-Side JWT Storage (`localStorage`):** Tokens are stored in `localStorage` (`forma_token`), which simplifies cross-origin Vercel/Render deployment but makes tokens accessible to same-origin XSS. Mitigated by React escaping, `escapeHtml`/`safeColor` in `StudioEditor.jsx`, URL protocol allowlisting (`http:`/`https:`), and `helmet()`. Consider `HttpOnly; Secure; SameSite` cookies if moving to a same-site domain.
2. **In-Memory Rate Limiter & Gemini Cache:** `express-rate-limit` and the `60s` Gemini deduplication cache in `gemini.js` are process-local. If scaling horizontally across multiple backend instances, attach a shared Redis store.
3. **No Token Revocation / Password Reset Flow:** JWTs remain valid until expiration (`JWT_EXPIRES_IN`, default `7d`) as there is no token blocklist, email verification, or password-reset flow in the standalone app.
4. **Live-Server Deployment Secrets:** Operator must configure strong `JWT_SECRET`, `DATABASE_URL`, `GEMINI_API_KEY`, and exact `CLIENT_URL` in Render/Vercel environment settings before going live.
