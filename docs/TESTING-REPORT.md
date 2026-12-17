# Testing Report

This report records the exact automated, read-only live, isolated, PDF, and browser checks executed on the easyjob Standalone AI Resume Builder.

---

## 1. Backend Unit & Module Tests (`node --test`)

Executed in `backend/` with `NODE_ENV=test`: **26 / 26 passed, 0 failed, 0 skipped**.

| Test File | Tests | Coverage & Result |
|---|---|---|
| `test/ai.test.js` | 9 / 9 PASS | All 11 Writing Studio actions, duplicate line removal, unsupported number & percentage rejection, punctuation-aware skill matching, expanded skill rejection (`CI/CD`), rate-limit `429` and missing-key `503` mapping (mocked OpenAI SDK). |
| `test/ats-scoring.test.js` | 5 / 5 PASS | Weighted evidence-based scoring, null-category exclusion, punctuation/boundary matching, metadata omission in `resumeContentToText`, slash-separated skills (`HTML/CSS`) and canonical aliases (`React.js`, `NodeJS`, `Postgres`). |
| `test/auth-studio.test.js` | 3 / 3 PASS | Registration schema validation, Creation Studio project validation, `requireAuth` & `isUuid` rejection of missing/invalid/non-UUID tokens. |
| `test/db.test.js` | 5 / 5 PASS | Local optional SSL, verified SSL opt-in, production TLS enforcement, `DATABASE_CA_CERT`, stripping `sslmode=no-verify`. |
| `test/resume-validation.test.js` | 4 / 4 PASS | Personal required field validation, GitHub/portfolio link rules, URL/date/project validation, duplicate/empty skills, country phone validation. |

---

## 2. Live Database & Read-Only API Verification

Executed against live PostgreSQL `ai_cv_builder` (read-only; no migrations or writes executed):

- `node database-check.mjs`: Connected cleanly to `ai_cv_builder` (`public` schema), confirmed all 9 tables present (`users`, `resumes`, `ats_analyses`, `ats_tailored_versions`, `career_roadmaps`, `interview_sessions`, `creation_categories`, `creation_templates`, `creation_projects`).
- `GET /api/health` → `200` (`database: "connected"`).
- `GET /api/templates/categories` → `200` (`15` categories).
- `GET /api/templates` & `?category=cover-letter&q=classic` → `200` (`15` total, `1` filtered).
- `GET /api/templates/cover-letter-classic` / missing ID → `200` / `404`.
- All 12 protected endpoints without/invalid/expired JWT → `401`.
- `POST /api/auth/register` invalid body → `400`; `POST /api/auth/login` bad format (`400`) & nonexistent email (`401`); malformed JSON → `400`; untrusted CORS origin → `403`.

---

## 3. Isolated HTTP & Mocked-Controller Workflow Checks

- **Isolated Express HTTP server (synthetic `JWT_SECRET`, unreachable `DATABASE_URL`):**
  - Upload validation: `.txt` → `400`, extensionless `"pdf"` → `400`, spoofed PDF bytes → `415`, valid PDF extraction → `200` (`98` chars extracted), damaged `.docx` → `422`.
  - Malformed UUID params on 5 endpoints → `404`.
  - DB failure on `GET /api/resumes` → `500` clean JSON without stack trace.
  - Auth rate limiter on `/api/auth/login` → `429` after 30 requests.
- **Mocked-DB + Mocked-OpenAI Controller E2E Flows:**
  - Auth (`register` 201, duplicate `409`, `login` 200, wrong password `401`, `me` 200) — **PASS**.
  - Resumes CRUD (`create` 201, `edit` 200, cross-user `get` 404, `duplicate` 201, `delete` 200) — **PASS**.
  - ATS (`analyze`, saved-CV `tailor`, `saveTailoredVersion`, uploaded-resume `tailor` with hallucinated skill stripped) — **PASS**.
  - Career Roadmap (`gap` 201, `list` 200, `toggleTask` 200) — **PASS**.
  - Interview Prep (`generate` 201 with unsupported sample cleared, `saveAnswers` 200, `evaluate` 200, `get` 200) — **PASS**.
  - Creation Studio (`create` 201, `update` 200, cross-user `get` 404, `delete` 200) — **PASS**.

---

## 4. PDF Export Verification (All 14 Templates × 2 Layouts)

Generated and parsed **28 PDFs** (`modern`, `executive`, `classic`, `minimal`, `creative`, `technical`, `compact`, `academic`, `professional`, `dublin`, `fresher`, `software`, `data-analyst`, `ats` × `single` & `two-column`) using `createCVDocument` + `pdf-parse` + visual page inspection:

- All 28 PDFs preserved full name, email, 5 work experience roles, education, 3 projects, skills, certifications, languages, and clickable `mailto:`/`https://` link annotations.
- Multi-page overflow (`2` pages in single-column, `1` page in two-column) wrapped cleanly without clipped lines or overlapping headers.
- Visually inspected rendered PDF pages for `modern` (single & two-column), `executive`, `creative`, `technical`, `ats`, `classic`, and `dublin`.

---

## 5. Frontend Build & Headless Browser Responsive QA (Phase 4 Rebranded UI)

- **Production build (`npm run build`):** Succeeded cleanly in `7.10s` via Vite (`1972` modules transformed, zero errors). Lazy-loaded route splitting keeps the main entry chunk `index` at `273.77 kB` (`87.71 kB` gzip), `Editor` (with `libphonenumber-js`) at `146.96 kB`, `pdf` (`jsPDF`) at `390.30 kB`, and feature modules at `1.09–18.52 kB`.
- **Headless Chromium (Edge CDP) across 11 routes × 5 viewports (`390`, `768`, `900`, `1024`, `1440` px) with intercepted mock API responses:**
  - Routes tested: `/login`, `/terms`, `/register`, `/`, `/templates`, `/resumes`, `/editor/:id`, `/ats`, `/ai-writer`, `/career`, `/studio/:id`.
  - **Brand verification:** Title `easyjob | AI Resume Builder`, background `rgb(247, 251, 255)`, text `rgb(15, 23, 42)`, base font size `15px`, Inter font stack, stacked auth lockup with official `easyjob-mark.png` logo and tagline `"Apply smarter. Get shortlisted faster."`, compact sidebar lockup (`easyjob` / `AI Resume Builder`), and footer `easyjob Technologies Private Limited` all verified in live DOM.
  - **Horizontal overflow:** `0` overflows (`scrollWidth <= innerWidth` across all 55 route × viewport checks).
  - **Console / uncaught page errors / failed requests:** `0` console errors, `0` page errors, `0` failed requests.
  - **Interactive checks:** Form validation on `/register`, preview modal open + Escape-close on `/`, 8 editor tabs + skills textarea on `/editor/:id`, Interview Prep tab switch on `/career` all verified.

---

## 6. Live End-to-End Smoke Test (17 December 2026)

Executed against live PostgreSQL `ai_cv_builder` and the live OpenAI API (`gpt-5.4-mini`) on a local backend instance: **11 / 11 steps passed**.

- Register with an uppercase email → `201`; same email in lowercase → `409` (case-insensitive uniqueness from `005_indexes.sql`).
- Login → `200`; `/api/auth/me` → `200`.
- Create CV → `201`; save CV with AI summary → `200`; reload → summary persisted.
- AI summary (Writing Studio) → `200`, 57–78 words, no third-person pronouns (she/her/he/his).
- ATS analysis of the saved CV → `200`; delete CV → `200`.
- Test users were deleted from the database afterwards.

Backend unit tests after the OpenAI migration: **30 / 30 passed**.
