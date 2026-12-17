# easyjob — Standalone AI Resume Builder

A full-stack standalone AI Resume Builder and Creation Studio branded for **easyjob** (`Apply smarter. Get shortlisted faster.`), built with React + Vite, Express, PostgreSQL, JWT authentication, OpenAI (ChatGPT) AI assistance, 14 selectable CV templates, multi-page live preview, and client-side PDF export.

Operated by **easyjob Technologies Private Limited**.

> **Note:** No `.env` secrets, API keys, or hosted database credentials are included in this package. Configure `backend/.env` and `frontend/.env` from their `.env.example` templates before running locally.

---

## Documentation Index

- [Installation & Deployment Guide](docs/INSTALLATION-GUIDE.md)
- [Environment Variables Guide](docs/ENVIRONMENT-VARIABLES.md)
- [Database Setup & Migration Guide](docs/DATABASE-GUIDE.md)
- [API Documentation](docs/API-DOCUMENTATION.md)
- [Feature Documentation](docs/FEATURES.md)
- [Testing Report](docs/TESTING-REPORT.md)
- [Security Report](docs/SECURITY-REPORT.md)
- [Known Issues & Limitations](docs/KNOWN-ISSUES.md)
- [easyjob Integration Preparation Guide](docs/easyjob-integration-guide.md)

---

## Quick Start

1. **Database:** Create a PostgreSQL 14+ database named `ai_cv_builder`, then run `backend/database/migrations/schema.sql` followed by `backend/database/migrations/004_creation_studio.sql` (or `002`, `003`, `004` in order for existing databases).
2. **Backend:**
   ```powershell
   cd backend
   Copy-Item .env.example .env
   npm install
   node database-check.mjs
   npm run dev
   ```
3. **Frontend:**
   ```powershell
   cd frontend
   Copy-Item .env.example .env
   npm install
   npm run dev
   ```
4. Open `http://localhost:5173`.

---

## Key Capabilities

- **Authentication & Ownership:** Bcrypt-hashed accounts, HS256 JWT sessions, strict per-user ownership on every CV, ATS analysis, roadmap, interview session, and Creation Studio project.
- **CV Editor & PDF Export:** 8-tab structured editor with strict contact/phone/URL/date validation, 14 templates, live A4 multi-page preview, and `jsPDF` multi-page export.
- **OpenAI AI Writing Studio:** 11 writing/tailoring actions with backend-only OpenAI calls, timeouts, response caching, and strict evidence checks (rejects ungrounded numbers and skills).
- **ATS Analyzer & Tailored Versions:** PDF/DOCX in-memory text extraction, deterministic evidence-based scoring across keywords/title/experience/education, and non-destructive tailored CV versioning.
- **Career Lab:** Job-specific skill-gap learning roadmaps with progress tracking, plus CV-grounded technical/HR/scenario interview prep and evaluation.
- **Creation Studio:** 15 template categories across resumes, cover letters, presentations, social media, HR documents, certificates, and portfolios with PNG/JPEG/print export.
