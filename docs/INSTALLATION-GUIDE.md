# Installation and Deployment Guide

---

## 1. Local Development Setup

### Prerequisites
- Node.js 20+ (tested on Node.js v22.23.1)
- npm
- PostgreSQL 14+
- A Google Gemini API key (required only for AI features)

### Step 1: Database Setup
1. Create PostgreSQL database `ai_cv_builder`.
2. Execute `backend/database/migrations/schema.sql` and `backend/database/migrations/004_creation_studio.sql` (see [DATABASE-GUIDE.md](./DATABASE-GUIDE.md)).

### Step 2: Backend Setup
```powershell
cd backend
Copy-Item .env.example .env
# Edit backend/.env with your DATABASE_URL, a strong JWT_SECRET (>=32 chars), and GEMINI_API_KEY
npm install
node database-check.mjs
npm run dev
```
Verify `http://localhost:5000/api/health` returns `{"status":"ok","database":"connected","service":"AI CV Builder API"}`.

### Step 3: Frontend Setup
```powershell
cd frontend
Copy-Item .env.example .env
npm install
npm run dev
```
Open `http://localhost:5173`. (On Windows, `start.bat` in the project root can also launch both dev servers once `.env` files and `npm install` are complete.)

---

## 2. Production Build & Deployment Preparation

### Backend (Render)
Use the included [render.yaml](../render.yaml) blueprint (`rootDir: backend`, `buildCommand: npm ci`, `startCommand: npm start`, `healthCheckPath: /api/health`):
1. Set `NODE_ENV=production`.
2. Provide `DATABASE_URL` (PostgreSQL with TLS enabled; `db.js` automatically enforces `rejectUnauthorized: true`).
3. Optionally set `DATABASE_CA_CERT` if your PostgreSQL host uses a private CA.
4. Set `JWT_SECRET` (minimum 32 random characters; Render can auto-generate).
5. Set `GEMINI_API_KEY` and `GEMINI_MODEL` (default `gemini-2.5-flash`).
6. Set `CLIENT_URL` to your exact deployed frontend origin (for example, `https://easyjob-cv.vercel.app`).

### Frontend (Vercel)
Use the included [frontend/vercel.json](../frontend/vercel.json) SPA rewrite configuration (`outputDirectory: dist`, `buildCommand: npm run build`):
1. Set project Root Directory to `frontend`.
2. Set `VITE_API_URL` to your deployed backend URL ending in `/api` (for example, `https://easyjob-cv-api.onrender.com/api`).
3. Verify `npm run build` completes cleanly before deploying.
