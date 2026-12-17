# Database Setup and Migration Guide

The Standalone AI CV Builder connects directly to PostgreSQL via `pg` (without Prisma) using SQL schema and migration files located in `backend/database/migrations/`.

---

## 1. Prerequisites

- PostgreSQL 14 or newer
- `pgcrypto` extension support (enabled automatically by `schema.sql`)
- Database backup taken via `pg_dump` before applying migrations to an existing database

---

## 2. Fresh Database Installation

1. Create the database:
   ```sql
   CREATE DATABASE ai_cv_builder;
   ```
2. Connect to `ai_cv_builder` and run the base schema followed by Creation Studio seed tables:
   1. `backend/database/migrations/schema.sql`
   2. `backend/database/migrations/004_creation_studio.sql`
3. Verify tables and TLS configuration from `backend/`:
   ```powershell
   node database-check.mjs
   ```

---

## 3. Existing Database Migration Order

If migrating an older database that already contains `users` and `resumes`:

1. **Take a full backup first:**
   ```powershell
   pg_dump "$env:DATABASE_URL" -Fc -f ai_cv_builder_backup.dump
   ```
2. Run the additive migrations in exact order:
   1. `backend/database/migrations/002_ats_analyses.sql` — Creates `ats_analyses` and `ats_tailored_versions`.
   2. `backend/database/migrations/003_career_suite.sql` — Creates `career_roadmaps` and `interview_sessions`.
   3. `backend/database/migrations/004_creation_studio.sql` — Adds `users.terms_accepted_at`, creates `creation_categories`, `creation_templates`, and `creation_projects`, and seeds 15 categories and 15 templates using `ON CONFLICT DO NOTHING`.

> **Idempotency Note:** All DDL statements use `IF NOT EXISTS` / `ADD COLUMN IF NOT EXISTS` and seeds use `ON CONFLICT ... DO NOTHING`. They preserve existing `users` and `resumes` records.

---

## 4. Schema Overview

| Table | Purpose | Key Relationships |
|---|---|---|
| `users` | Registered candidate accounts (`id`, `name`, `email`, `password_hash`, `terms_accepted_at`) | Referenced by all user-owned tables |
| `resumes` | Saved CVs (`title`, `template`, `accent_color`, `content` JSONB) | `user_id -> users(id) ON DELETE CASCADE` |
| `ats_analyses` | Stored resume vs. job description analyses & tailored drafts | `user_id -> users(id) CASCADE`, `source_resume_id -> resumes(id) SET NULL` |
| `ats_tailored_versions` | Audit link between an ATS analysis and saved tailored CV | `analysis_id -> ats_analyses(id) CASCADE`, `resume_id -> resumes(id) CASCADE`, `user_id -> users(id) CASCADE` |
| `career_roadmaps` | Persisted skill-gap analyses and weekly learning tasks | `user_id -> users(id) CASCADE`, `source_resume_id -> resumes(id) SET NULL` |
| `interview_sessions` | Generated interview questions, candidate answers, and AI evaluation | `user_id -> users(id) CASCADE`, `source_resume_id -> resumes(id) SET NULL` |
| `creation_categories` | 15 template categories (`resume`, `document`, `graphic`, `presentation`) | Referenced by `creation_templates` and `creation_projects` |
| `creation_templates` | Starter template metadata, editor field definitions, default content, and palettes | `category_slug -> creation_categories(slug) RESTRICT` |
| `creation_projects` | User-owned non-resume Creation Studio documents/designs | `user_id -> users(id) CASCADE`, `template_id -> creation_templates(id) RESTRICT`, `category_slug -> creation_categories(slug) RESTRICT` |

---

## 5. PostgreSQL TLS Behavior (`backend/src/db.js` & `backend/database-check.mjs`)

- **Local development (`NODE_ENV=development`):** TLS is optional by default (`DATABASE_SSL` unset/`false`), or certificate-verified when `DATABASE_SSL=true`. Insecure URL parameters (`sslmode=no-verify`, `ssl=0`) are stripped automatically.
- **Production (`NODE_ENV=production`):** Certificate-verified TLS (`rejectUnauthorized: true`) is **always enforced**, ignoring `DATABASE_SSL=false` or insecure query string overrides.
- **Private Root CAs:** Set `DATABASE_CA_CERT` (PEM string, literal `\n` supported) or `sslrootcert` if your database uses a private CA.
