import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { pool } from './db.js';
import { register, login, me, requireAuth } from './auth.js';
import { listResumes, getResume, saveResume, deleteResume, renameResume, duplicateResume } from './resumes.js';
import { generateAI } from './ai.js';
import { extractUpload, extractResumeText, analyzeResume, listAnalyses, getAnalysis, tailorAnalysis, saveTailoredVersion } from './ats.js';
import { analyzeCareerGap, listCareerRoadmaps, updateRoadmapTask } from './career.js';
import { generateInterview, listInterviews, getInterview, saveInterviewAnswers, evaluateInterview } from './interviews.js';
import { listTemplateCategories, listTemplates, getTemplate, listProjects, getProject, createProject, updateProject, duplicateProject, deleteProject } from './studio.js';

const app = express();
const isProduction = process.env.NODE_ENV === 'production';
if (isProduction) app.set('trust proxy', 1);

const allowedOrigins = new Set(
  String(process.env.CLIENT_URL || (isProduction ? '' : 'http://localhost:5173'))
    .split(',')
    .map(origin => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean)
);
if (isProduction && !allowedOrigins.size) {
  console.warn('CLIENT_URL is not configured in production; cross-origin browser requests will be rejected.');
}

app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    const normalizedOrigin = origin.replace(/\/+$/, '');
    if (allowedOrigins.has(normalizedOrigin)) return callback(null, true);
    return callback(Object.assign(new Error('Origin not allowed by CORS.'), { status: 403 }));
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json({ limit: '1mb' }));

const authLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Please wait a few minutes and try again.' }
});
const apiLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please slow down and try again shortly.' }
});
const aiLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'AI request limit reached. Please wait a few minutes before retrying.' }
});

app.use('/api', apiLimit);
app.get('/api/health', async (_req, res) => {
  let db = 'disconnected';
  try {
    await pool.query('SELECT 1');
    db = 'connected';
  } catch {}
  res.json({ status: 'ok', database: db, service: 'AI CV Builder API' });
});

app.post('/api/auth/register', authLimit, register);
app.post('/api/auth/login', authLimit, login);
app.get('/api/auth/me', requireAuth, me);

app.get('/api/resumes', requireAuth, listResumes);
app.post('/api/resumes', requireAuth, saveResume);
app.get('/api/resumes/:id', requireAuth, getResume);
app.put('/api/resumes/:id', requireAuth, saveResume);
app.patch('/api/resumes/:id', requireAuth, renameResume);
app.post('/api/resumes/:id/duplicate', requireAuth, duplicateResume);
app.delete('/api/resumes/:id', requireAuth, deleteResume);

app.post('/api/ai/generate', requireAuth, aiLimit, generateAI);

app.post('/api/ats/extract', requireAuth, aiLimit, extractUpload, extractResumeText);
app.post('/api/ats/analyze', requireAuth, analyzeResume);
app.get('/api/ats/analyses', requireAuth, listAnalyses);
app.get('/api/ats/analyses/:id', requireAuth, getAnalysis);
app.post('/api/ats/analyses/:id/tailor', requireAuth, aiLimit, tailorAnalysis);
app.post('/api/ats/analyses/:id/versions', requireAuth, saveTailoredVersion);

app.post('/api/career/gap', requireAuth, aiLimit, analyzeCareerGap);
app.get('/api/career/roadmaps', requireAuth, listCareerRoadmaps);
app.patch('/api/career/roadmaps/:id/tasks/:taskId', requireAuth, updateRoadmapTask);

app.post('/api/interviews', requireAuth, aiLimit, generateInterview);
app.get('/api/interviews', requireAuth, listInterviews);
app.get('/api/interviews/:id', requireAuth, getInterview);
app.put('/api/interviews/:id/answers', requireAuth, saveInterviewAnswers);
app.post('/api/interviews/:id/evaluate', requireAuth, aiLimit, evaluateInterview);

app.get('/api/templates/categories', listTemplateCategories);
app.get('/api/templates', listTemplates);
app.get('/api/templates/:id', getTemplate);

app.get('/api/projects', requireAuth, listProjects);
app.post('/api/projects', requireAuth, createProject);
app.get('/api/projects/:id', requireAuth, getProject);
app.put('/api/projects/:id', requireAuth, updateProject);
app.post('/api/projects/:id/duplicate', requireAuth, duplicateProject);
app.delete('/api/projects/:id', requireAuth, deleteProject);

app.use((err, _req, res, _next) => {
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid JSON request payload.' });
  }
  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
  console.error('Server error:', err?.message || 'Unknown error');
  res.status(status).json({ message: status < 500 ? err.message : 'Unexpected server error.' });
});

const port = process.env.PORT || 5000;
app.listen(port, () => console.log(`AI CV Builder API running at http://localhost:${port}`));
