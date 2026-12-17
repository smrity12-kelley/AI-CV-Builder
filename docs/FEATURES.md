# Feature Documentation

## 1. Authentication & Account Workspace
- **Registration & Sign-In (`AuthPage.jsx`, `auth.js`):** Email/password registration requiring password complexity (8+ characters, upper/lowercase, digit) and explicit Terms & Conditions acceptance (`terms_accepted_at`). Passwords are hashed with `bcryptjs` (cost factor 12).
- **Session Handling (`api.js`, `App.jsx`):** Uses HS256 JWTs (`7d` default expiry) verified via `/api/auth/me` on app load, with automatic session clearing on `401 Unauthorized`.

## 2. Resume Editor & 14 Templates
- **Structured Resume Editor (`App.jsx`, `resumeValidation.js`):** Multi-tab editor covering Personal Details, Professional Summary, Work Experience, Education, Projects, Skills/Certifications/Languages, Cover Letter, and Design.
- **Validation (`resume-validation.js`, `resumeValidation.js`):** Shared client/server validation for required contact fields, country-specific phone numbers (`libphonenumber-js`), strict `http://`/`https://` URLs, `YYYY-MM` date ordering, and non-empty/non-duplicate skills.
- **Auto-Save Queue:** Serialized debounced saves (`850ms`) prevent race conditions and block persisting invalid states.
- **14 Selectable Templates & Design Controls:** `modern`, `executive`, `classic`, `minimal`, `creative`, `technical`, `compact`, `academic`, `professional`, `dublin`, `fresher`, `software`, `data-analyst`, and `ats`, plus font family, spacing (`compact`/`standard`/`relaxed`), single/two-column layout, and custom accent color.
- **Live Preview & Client-Side PDF Export (`ResumePreview.jsx`, `pdf.js`):** Multi-page A4 live preview pagination and `jsPDF` export preserving single/two-column layouts, page breaks, styling, and clickable `mailto:`/`tel:`/`https://` links.

## 3. OpenAI AI Writing Studio (`AIWritingAssistant.jsx`, `ai.js`)
- **11 Actions:** `summary`, `bullets`, `enhance`, `grammar`, `tone`, `actionVerbs`, `project`, `coverLetter`, `tailor`, `skills`, and `improve`.
- **Evidence Guardrails:** Rejects generated text containing numbers/percentages or recognized technical skills not present in the candidate's source evidence (`422`), strips markdown fences and duplicate lines, and requires explicit user staging (`Replace` / `Append` / `Undo`) + `Accept Suggestion` before modifying any saved CV.

## 4. ATS Analyzer & Tailored CV Versioning (`ATSAnalyzer.jsx`, `ats.js`, `ats-scoring.js`)
- **Input Sources:** Saved PostgreSQL CVs or uploaded PDF/DOCX files (in-memory extraction up to 8 MB / 30,000 characters).
- **Deterministic Evidence Scoring:** Weighted comparison across Keywords (55%), Job Title (20%), Experience Years (15%), and Education (10%), excluding categories without explicit evidence and normalizing remaining weights.
- **Punctuation-Safe & Alias-Aware Matching:** Recognizes `React.` / `Node.js,` / `C++` / `C#` / `.NET` / `HTML/CSS` and safe aliases (`React.js`, `NodeJS`, `Postgres`, `ASP.NET`) while rejecting partial-word false positives (`ReactNative`, `NoSQL`).
- **Separate Tailored Drafts:** Ranks existing sections by job relevance for saved CVs or uses OpenAI + strict verbatim grounding (`sanitizeParsedResume`) for uploaded resumes, saving new versions without overwriting originals.

## 5. Career Lab (`CareerSuite.jsx`, `CareerGap.jsx`, `InterviewPrep.jsx`)
- **Career Roadmap (`career.js`):** Compares a saved CV against a job description, generates one practical learning/project task per missing skill via OpenAI, and persists task completion checkboxes.
- **Interview Preparation (`interviews.js`):** Generates 6–12 technical, HR, and scenario questions with CV-grounded sample answers (unsupported numbers/skills are cleared), supports interactive mock-interview mode, saves candidate responses, and evaluates submitted answers using a structured OpenAI rubric.

## 6. Creation Studio (`CreationDashboard.jsx`, `TemplateMarketplace.jsx`, `StudioEditor.jsx`)
- **15 Categories & Template Marketplace:** Browse/search across resume and non-resume categories (`cover-letter`, `presentations`, `social-media`, `business`, `hr`, `certificates`, `portfolio`, etc.).
- **Reusable Studio Editor:** Edit fields, accent color, font, and layout with live preview, project duplication/deletion, PNG/JPEG canvas export for graphic/presentation items, and print/PDF export for documents.
