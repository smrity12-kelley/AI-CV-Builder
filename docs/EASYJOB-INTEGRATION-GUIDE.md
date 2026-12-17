# easyjob Integration Preparation Guide

> **Scope & Status:** This guide prepares the Standalone `easyjob` AI CV Builder for future integration with the main easyjob platform (`easyjob Technologies Private Limited`). **No easyjob files were modified**, and no integration code has been written. Items marked **[Confirm with easyjob Team]** represent database schema, auth claim, or platform details that must be verified directly from easyjob's actual repository before implementation.

---

## 1. Existing Standalone Authentication Architecture

In the standalone application (`backend/src/auth.js`):
- Passwords are stored in PostgreSQL `users.password_hash` using `bcryptjs` (cost factor 12).
- `POST /api/auth/register` and `POST /api/auth/login` issue HMAC-SHA256 (`HS256`) JWTs signed with `process.env.JWT_SECRET` (default `7d` expiry via `JWT_EXPIRES_IN`).
- Token payload contains `{ sub: user.id, email: user.email }`, where `sub` is the user's UUID.
- `requireAuth` middleware validates `Authorization: Bearer <token>`, pins `algorithms: ['HS256']`, validates `payload.sub` as a UUID, and attaches `req.user` (`req.user.sub`) for downstream ownership queries.
- Frontend stores the active session in `localStorage` (`frontend/src/api.js`) and verifies it on load via `GET /api/auth/me`.

---

## 2. Replacing Standalone Login with easyjob Candidate Identity

To integrate into easyjob without maintaining duplicate candidate accounts:
1. **Verify easyjob Candidate Tokens in `requireAuth`:**
   - Replace standalone `jwt.verify(token, getJwtSecret())` with verification against easyjob's identity provider (e.g., Supabase Auth JWT secret or JWKS public key) or an easyjob BFF-signed internal token.
   - Extract the canonical candidate UUID as `req.user.sub` and explicitly enforce candidate role/account-type authorization (returning `403` if an employer token calls candidate CV builder endpoints).
2. **Retire Standalone Auth Routes & Pages:**
   - Disable or remove `/api/auth/register` and `/api/auth/login` in integrated mode (optionally keeping `/api/auth/me` mapped to easyjob's candidate profile lookup).
   - Remove standalone `/login`, `/register`, and `/terms` routes from `frontend/src/pages/App.jsx` and pass easyjob's active session token into `frontend/src/api.js`.

**[Confirm with easyjob Team]:**
- Exact easyjob auth mechanism (Supabase Auth JWTs, custom JWT, or HttpOnly cookie session).
- Signing algorithm (`HS256` secret vs `RS256`/`ES256` JWKS endpoint) and exact JWT claim identifying candidate vs employer role.

---

## 3. Reusable Resume & Career APIs

All existing Express controllers isolate tenant data strictly by `user_id = req.user.sub`, so once `requireAuth` populates `req.user.sub` with the easyjob candidate UUID, these endpoints can be reused directly:

| Module | Reusable Endpoints | Notes |
|---|---|---|
| **Resumes** | `GET /api/resumes`, `POST /api/resumes`, `GET /api/resumes/:id`, `PUT /api/resumes/:id`, `PATCH /api/resumes/:id`, `POST /api/resumes/:id/duplicate`, `DELETE /api/resumes/:id` | Strict `validateResumeContent()` on save (`PUT`). |
| **ATS / Find Your Fit** | `POST /api/ats/extract`, `POST /api/ats/analyze`, `GET /api/ats/analyses`, `GET /api/ats/analyses/:id`, `POST /api/ats/analyses/:id/tailor`, `POST /api/ats/analyses/:id/versions` | Can accept easyjob `job_description` directly from a job posting. |
| **AI Writing Studio** | `POST /api/ai/generate` | Stateless Gemini proxy with evidence/number/skill guardrails. |
| **Career Lab** | `POST /api/career/gap`, `GET /api/career/roadmaps`, `PATCH /api/career/roadmaps/:id/tasks/:taskId`, `POST /api/interviews`, `GET /api/interviews`, `GET /api/interviews/:id`, `PUT /api/interviews/:id/answers`, `POST /api/interviews/:id/evaluate` | Private to candidate only. |
| **Creation Studio** | `GET /api/templates/categories`, `GET /api/templates`, `GET /api/templates/:id`, `GET/POST/PUT/DELETE /api/projects` | Reusable catalog + candidate-owned projects. |

---

## 4. Database Table Mapping to easyjob Supabase PostgreSQL

Standalone tables in `public`:
- **`users`** → **Do not duplicate** if easyjob already manages users in Supabase (`auth.users` / `public.profiles` / `public.candidates`). Map all `user_id` foreign keys in the CV Builder tables below to easyjob's canonical candidate UUID.
- **Candidate-Owned Tables to Migrate (into `cv_builder` schema or `cv_*` prefixed tables):**
  - `resumes`
  - `ats_analyses`
  - `ats_tailored_versions`
  - `career_roadmaps`
  - `interview_sessions`
  - `creation_projects`
- **Shared Catalog Tables:**
  - `creation_categories`
  - `creation_templates`
- **Row-Level Security (RLS):** If Supabase client queries are ever enabled, apply RLS policies requiring `auth.uid() = user_id` on every candidate-owned table. Keep Express server queries parameterized and filtered by `user_id = $n`.

**[Confirm with easyjob Team]:**
- Exact table/column names for easyjob candidate profiles (`auth.users(id)` vs `candidates(id)`).
- Whether CV Builder tables should live in a dedicated PostgreSQL schema (`cv_builder.*`) or `public.*`.
- Required `ON DELETE CASCADE` / retention rules on account deletion.

---

## 5. Required Environment Variables

Configure exclusively via hosting provider secret managers (Render / Vercel / easyjob environment):
- **Backend (`backend/.env`):** `PORT`, `NODE_ENV=production`, `CLIENT_URL` (exact easyjob origin), `DATABASE_URL` (Supabase/PostgreSQL pooler or direct TLS URI), `DATABASE_CA_CERT` (if private CA required), `JWT_SECRET` (or easyjob verification secret/JWKS URL upon integration), `JWT_EXPIRES_IN`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_MS`.
- **Frontend (`frontend/.env`):** `VITE_API_URL` pointing to the backend API base URL. Never expose `GEMINI_API_KEY`, `JWT_SECRET`, or `DATABASE_URL` in frontend code or `VITE_*` variables.

---

## 6. Backend-Only Gemini AI Access

- All Gemini calls run exclusively in `backend/src/gemini.js` (`generateWithGemini`) using `process.env.GEMINI_API_KEY` and `process.env.GEMINI_MODEL` (default `gemini-2.5-flash`).
- Shared protections already in place: 25s request timeout (`504`), rate-limit handling (`429`), safety-block handling (`422`), 60s response deduplication cache, Express `aiLimit` (`40` req / 15 min), and strict evidence/number/skill validation in `ai.js`, `ats.js`, and `interviews.js`.
- **Policy:** Do not call Gemini directly from React or embed API keys in HTML, JS bundles, docs, or ZIP deliverables.

---

## 7. Associating Candidate-Owned Resumes with Job Applications

Because candidates continue editing and tailoring resumes in `resumes`, **do not** link job applications purely to a mutable `resumes.id` row without an immutable snapshot.
- **Recommended Pattern:** When a candidate applies to an easyjob posting using a selected CV (or tailored version from `ats_tailored_versions`), create an immutable submission record (e.g., `application_resume_submissions` storing `application_id`, `candidate_id`, `source_resume_id`, `resume_snapshot` JSONB, optional rendered `pdf_storage_path`, and `submitted_at`).
- This ensures later edits or deletions in the candidate's CV Builder never alter or break a previously submitted job application.

**[Confirm with easyjob Team]:**
- Exact schema of easyjob's `jobs` and `applications` tables and primary key types.
- Supabase Storage bucket name and upload rules if storing rendered submission PDFs.

---

## 8. Authorized Employer Access to Exact Submitted Resume Versions

Employers must **only** access the specific immutable resume snapshot/PDF submitted to a job application owned by their employer account:
1. Verify authorization: confirm the authenticated employer owns (or belongs to the company owning) the target `job_id`, and that the `application_id` has a corresponding submission record.
2. Serve **only** the immutable `resume_snapshot` or a short-lived signed URL for that application's submitted PDF.
3. **Never** grant employers access to `resumes` (mutable drafts), `ats_analyses`, `career_roadmaps`, or `interview_sessions`—all ATS match analyses and interview feedback remain strictly private to the candidate.

**[Confirm with easyjob Team]:**
- Employer authorization model (single `employer_id` vs multi-recruiter `company_members` table).
- Application withdrawal and GDPR/account-deletion cleanup rules.
