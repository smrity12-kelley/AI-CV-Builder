# API Documentation

Base URL: `http://localhost:5000/api` (or your configured `VITE_API_URL` in production).

All protected endpoints require an `Authorization: Bearer <jwt>` header signed with `HS256`. Invalid UUID path parameters return `404`. Rate limits apply globally (`/api`: 300 req / 15 min), on auth (`/api/auth/register`, `/api/auth/login`: 30 req / 15 min), and on AI / upload endpoints (40 req / 15 min).

---

## Health

### `GET /api/health`
- **Auth:** Public
- **Response (`200`):** `{ "status": "ok", "database": "connected" | "disconnected", "service": "AI CV Builder API" }`

---

## Authentication (`/api/auth`)

### `POST /api/auth/register`
- **Auth:** Public (auth rate limit)
- **Body:** `{ "name": string (2..120), "email": string, "password": string (8..100, upper+lower+digit), "termsAccepted": true }`
- **Responses:** `201 { token, user }`, `400` validation error, `409` duplicate email, `429` rate limited.

### `POST /api/auth/login`
- **Auth:** Public (auth rate limit)
- **Body:** `{ "email": string, "password": string }`
- **Responses:** `200 { token, user }`, `400` invalid format, `401` incorrect credentials, `429` rate limited.

### `GET /api/auth/me`
- **Auth:** Bearer JWT
- **Responses:** `200 { user }`, `401` unauthorized/expired, `404` user not found.

---

## Resumes (`/api/resumes`)

All routes enforce `user_id = req.user.sub`.

| Method & Path | Description | Body / Validation | Success |
|---|---|---|---|
| `GET /api/resumes` | List user's saved CVs (metadata only) | — | `200 { resumes }` |
| `POST /api/resumes` | Create a new CV | `{ title?, template?, accentColor?, content }` | `201 { resume }` |
| `GET /api/resumes/:id` | Load single CV with `content` | UUID `:id` | `200 { resume }` |
| `PUT /api/resumes/:id` | Validate and save CV updates | Strict `validateResumeContent(content)` (`400` with `errors[]` if invalid) | `200 { resume }` |
| `PATCH /api/resumes/:id` | Rename CV | `{ title: string (1..160) }` | `200 { resume }` |
| `POST /api/resumes/:id/duplicate` | Duplicate CV as `Copy of ...` | — | `201 { resume }` |
| `DELETE /api/resumes/:id` | Delete owned CV | — | `200 { message }` |

---

## AI Writing Studio (`/api/ai`)

### `POST /api/ai/generate`
- **Auth:** Bearer JWT (AI rate limit)
- **Body:**
  ```json
  {
    "action": "summary | bullets | enhance | grammar | tone | actionVerbs | project | coverLetter | tailor | skills | improve",
    "text": "string (3..10000)",
    "role": "optional string (<=160)",
    "experience": "optional string (<=12000)",
    "jobDescription": "optional string (<=8000; required for coverLetter & tailor)",
    "regenerate": false
  }
  ```
- **Grounding & Validation:** Rejects responses containing numbers or recognized skills absent from candidate evidence (`422`). Maps missing key (`503`), rate limit (`429`), timeout (`504`), safety block or invalid JSON (`422`/`502`).
- **Response (`200`):** `{ action, text }` (and `skills: [{ skill, evidence }]` when `action === "skills"`).

---

## ATS Analyzer & Tailoring (`/api/ats`)

| Method & Path | Description | Body / Notes | Success |
|---|---|---|---|
| `POST /api/ats/extract` | Extract text from uploaded resume | `multipart/form-data` field `resume` (`.pdf` or `.docx`, <= 8 MB, MIME + magic bytes verified) | `200 { fileName, extractedText, truncated }` |
| `POST /api/ats/analyze` | Score resume against job description | `{ resumeId, jobDescription }` XOR `{ resumeText, jobDescription }` (min 40 chars each) | `201 { analysis }` |
| `GET /api/ats/analyses` | List recent 20 analyses | — | `200 { analyses }` |
| `GET /api/ats/analyses/:id` | Get full saved analysis | UUID `:id` | `200 { analysis }` |
| `POST /api/ats/analyses/:id/tailor` | Build grounded tailored draft | Uses deterministic ordering for saved CVs or OpenAI + `sanitizeParsedResume` for uploaded text | `200 { tailoredContent }` |
| `POST /api/ats/analyses/:id/versions` | Save tailored draft as new CV | `{ title: string (1..160) }`; requires prior `/tailor` (`409` otherwise) | `201 { resume }` |

---

## Career Lab (`/api/career` & `/api/interviews`)

### Career Roadmaps
- `POST /api/career/gap` (`Bearer`, AI rate limit): `{ resumeId, jobDescription }` → Computes ATS gaps and uses OpenAI to create 1 learning step per missing skill. Returns `201 { roadmap }`.
- `GET /api/career/roadmaps` (`Bearer`): Returns recent 20 roadmaps (`200 { roadmaps }`).
- `PATCH /api/career/roadmaps/:id/tasks/:taskId` (`Bearer`): `{ completed: boolean }` → Updates task completion timestamp (`200 { tasks }`).

### Interview Preparation
- `POST /api/interviews` (`Bearer`, AI rate limit): `{ resumeId, jobDescription, questionCount (6..12) }` → Generates technical, HR, and scenario questions with CV-grounded `sampleAnswer` (unsupported claims cleared). Returns `201 { session }`.
- `GET /api/interviews` (`Bearer`): Returns recent 20 sessions (`200 { sessions }`).
- `GET /api/interviews/:id` (`Bearer`): Returns full session (`200 { session }`).
- `PUT /api/interviews/:id/answers` (`Bearer`): `{ answers: [{ questionId, answer }] }` (`200 { answers, updatedAt }`).
- `POST /api/interviews/:id/evaluate` (`Bearer`, AI rate limit): Evaluates answered questions via OpenAI rubric (`200 { feedback }`).

---

## Creation Studio (`/api/templates` & `/api/projects`)

- `GET /api/templates/categories` (Public): `200 { categories }`
- `GET /api/templates?category=&q=` (Public): `200 { templates }`
- `GET /api/templates/:id` (Public): `200 { template }` or `404`
- `GET /api/projects` (`Bearer`): List up to 100 owned projects (`200 { projects }`)
- `POST /api/projects` (`Bearer`): `{ templateId, title?, content?, accentColor?, fontFamily?, layout? }` → `201 { project }`
- `GET /api/projects/:id` (`Bearer`): `200 { project }` or `404`
- `PUT /api/projects/:id` (`Bearer`): `{ title, content, accentColor, fontFamily, layout }` → `200 { project }`
- `POST /api/projects/:id/duplicate` (`Bearer`): `201 { project }`
- `DELETE /api/projects/:id` (`Bearer`): `200 { message }`
