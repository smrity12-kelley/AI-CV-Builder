import path from 'node:path';
import multer from 'multer';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import { z } from 'zod';
import { pool } from './db.js';
import { calculateAtsAnalysis, resumeContentToText } from './ats-scoring.js';
import { generateWithGemini, parseGeminiJson } from './gemini.js';
import { containsTerm, normalizeText } from './text-matching.js';
import { isUuid } from './validation.js';

const MAX_FILE_SIZE = 8 * 1024 * 1024;
const ALLOWED_PDF_MIMES = new Set(['application/pdf', 'application/x-pdf', 'application/octet-stream']);
const ALLOWED_DOCX_MIMES = new Set([
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/zip',
  'application/x-zip-compressed',
  'application/octet-stream'
]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter(_req, file, callback) {
    const extension = path.extname(file.originalname || '').toLowerCase();
    const mime = String(file.mimetype || '').toLowerCase();
    if (extension === '.pdf' && (!mime || ALLOWED_PDF_MIMES.has(mime))) return callback(null, true);
    if (extension === '.docx' && (!mime || ALLOWED_DOCX_MIMES.has(mime))) return callback(null, true);
    return callback(new Error('Upload a PDF or DOCX resume.'));
  }
});

const analyzeSchema = z.object({
  resumeId: z.uuid().optional(),
  resumeText: z.string().trim().min(40).max(30000).optional(),
  jobDescription: z.string().trim().min(40).max(20000)
}).refine(value => Boolean(value.resumeId) !== Boolean(value.resumeText), {
  message: 'Choose a saved CV or provide extracted resume text.'
});

const saveSchema = z.object({ title: z.string().trim().min(1).max(160) });
const cvSchema = z.object({
  personal: z.object({
    fullName: z.string().max(160).optional(),
    headline: z.string().max(160).optional(),
    email: z.string().max(254).optional(),
    phone: z.string().max(80).optional(),
    location: z.string().max(160).optional(),
    website: z.string().max(300).optional(),
    linkedin: z.string().max(300).optional(),
    github: z.string().max(300).optional()
  }).optional(),
  summary: z.string().max(5000).optional(),
  experience: z.array(z.object({
    role: z.string().max(200).optional(),
    company: z.string().max(200).optional(),
    location: z.string().max(200).optional(),
    startDate: z.string().max(40).optional(),
    endDate: z.string().max(40).optional(),
    current: z.boolean().optional(),
    bullets: z.array(z.string().max(1200)).max(20).optional()
  })).max(40).optional(),
  education: z.array(z.object({
    degree: z.string().max(200).optional(),
    school: z.string().max(200).optional(),
    location: z.string().max(200).optional(),
    startDate: z.string().max(40).optional(),
    endDate: z.string().max(40).optional(),
    details: z.string().max(1200).optional()
  })).max(30).optional(),
  projects: z.array(z.object({
    name: z.string().max(200).optional(),
    link: z.string().max(500).optional(),
    description: z.string().max(2000).optional()
  })).max(40).optional(),
  skills: z.array(z.string().max(120)).max(100).optional(),
  certifications: z.array(z.string().max(300)).max(60).optional(),
  languages: z.array(z.string().max(100)).max(40).optional()
}).passthrough();

export function extractUpload(req, res, next) {
  upload.single('resume')(req, res, error => {
    if (!error) return next();
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    res.status(status).json({ message: error.message || 'Resume upload failed.' });
  });
}

export async function extractResumeText(req, res) {
  if (!req.file) return res.status(400).json({ message: 'Choose a PDF or DOCX resume to upload.' });
  const extension = path.extname(req.file.originalname || '').toLowerCase();
  const isPdf = extension === '.pdf' && req.file.buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  const isDocx = extension === '.docx' && req.file.buffer.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  if (!isPdf && !isDocx) return res.status(415).json({ message: 'The file contents do not match a supported PDF or DOCX document.' });

  try {
    let text;
    if (isPdf) {
      const parser = new PDFParse({ data: req.file.buffer });
      try {
        text = (await parser.getText({ first: 30 })).text;
      } finally {
        await parser.destroy();
      }
    } else {
      const result = await mammoth.extractRawText({ buffer: req.file.buffer });
      text = result.value;
    }
    const extractedText = String(text || '').replace(/\u0000/g, '').replace(/[ \t]+\n/g, '\n').trim().slice(0, 30000);
    if (extractedText.length < 40) return res.status(422).json({ message: 'No usable text was found. Scanned/image-only PDFs need OCR before analysis.' });
    res.json({
      fileName: path.basename(req.file.originalname),
      extractedText,
      truncated: String(text || '').length > extractedText.length
    });
  } catch (error) {
    console.error('Resume extraction error:', error.message);
    res.status(422).json({ message: 'Could not extract text. Check that the file is readable, unprotected and not damaged.' });
  }
}

export async function analyzeResume(req, res) {
  const parsed = analyzeSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Provide a resume and a job description (at least 40 characters each).' });
  const { jobDescription } = parsed.data;
  try {
    let resumeText = parsed.data.resumeText;
    let sourceResumeId = null;
    let sourceContent = null;
    if (parsed.data.resumeId) {
      const { rows } = await pool.query('SELECT id,content FROM resumes WHERE id=$1 AND user_id=$2', [parsed.data.resumeId, req.user.sub]);
      if (!rows[0]) return res.status(404).json({ message: 'CV not found.' });
      sourceResumeId = rows[0].id;
      sourceContent = rows[0].content;
      resumeText = resumeContentToText(sourceContent);
    }
    if (!resumeText || resumeText.length < 40) return res.status(422).json({ message: 'The selected resume does not contain enough readable text to analyze.' });

    const result = calculateAtsAnalysis({ resumeText, jobDescription, content: sourceContent });
    const jobTitle = result.jobTitle.target || '';
    const { rows } = await pool.query(
      'INSERT INTO ats_analyses(user_id,source_resume_id,source_resume_text,job_description,job_title,result) VALUES($1,$2,$3,$4,$5,$6::jsonb) RETURNING id,created_at AS "createdAt"',
      [req.user.sub, sourceResumeId, resumeText, jobDescription, jobTitle, JSON.stringify(result)]
    );
    res.status(201).json({ analysis: { id: rows[0].id, createdAt: rows[0].createdAt, ...result } });
  } catch (error) {
    console.error('ATS analysis error:', error);
    res.status(500).json({ message: 'Could not analyze this resume. Please try again.' });
  }
}

export async function listAnalyses(req, res) {
  try {
    const { rows } = await pool.query(
      'SELECT id,job_title AS "jobTitle",result,created_at AS "createdAt" FROM ats_analyses WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20',
      [req.user.sub]
    );
    res.json({ analyses: rows });
  } catch (error) {
    console.error('ATS history error:', error);
    res.status(500).json({ message: 'Could not load ATS analysis history.' });
  }
}

export async function getAnalysis(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'ATS analysis not found.' });
  try {
    const { rows } = await pool.query(
      'SELECT id,source_resume_id AS "sourceResumeId",source_resume_text AS "resumeText",job_description AS "jobDescription",job_title AS "jobTitle",result,tailored_content AS "tailoredContent",created_at AS "createdAt" FROM ats_analyses WHERE id=$1 AND user_id=$2',
      [req.params.id, req.user.sub]
    );
    if (!rows[0]) return res.status(404).json({ message: 'ATS analysis not found.' });
    res.json({ analysis: rows[0] });
  } catch (error) {
    console.error('ATS analysis lookup error:', error);
    res.status(500).json({ message: 'Could not load this ATS analysis.' });
  }
}

function isGrounded(value, source) {
  const text = normalizeText(value);
  return text.length > 1 && normalizeText(source).includes(text);
}

function groundedString(value, source, maxLength) {
  return typeof value === 'string' && value.length <= maxLength && isGrounded(value, source) ? value.trim() : '';
}

function groundedList(values, source, maxLength) {
  return (Array.isArray(values) ? values : []).map(value => groundedString(value, source, maxLength)).filter(Boolean);
}

function sanitizeParsedResume(value, sourceText) {
  const parsed = cvSchema.safeParse(value);
  if (!parsed.success) throw Object.assign(new Error('Gemini returned an invalid resume structure.'), { status: 502 });
  const data = parsed.data;
  const personal = Object.fromEntries(Object.entries(data.personal || {}).map(([key, text]) => [key, groundedString(text, sourceText, 500)]));
  const experience = (data.experience || []).map(item => {
    const entry = Object.fromEntries(Object.entries(item).filter(([key]) => key !== 'bullets' && key !== 'current').map(([key, text]) => [key, groundedString(text, sourceText, 1200)]));
    entry.current = Boolean(item.current) && (isGrounded('Present', sourceText) || isGrounded('Current', sourceText));
    entry.bullets = groundedList(item.bullets, sourceText, 1200);
    return entry;
  }).filter(item => item.role || item.company);
  const education = (data.education || []).map(item => Object.fromEntries(Object.entries(item).map(([key, text]) => [key, groundedString(text, sourceText, 1200)]))).filter(item => item.degree || item.school);
  const projects = (data.projects || []).map(item => Object.fromEntries(Object.entries(item).map(([key, text]) => [key, groundedString(text, sourceText, 2000)]))).filter(item => item.name || item.description);
  return {
    personal,
    summary: groundedString(data.summary, sourceText, 5000),
    experience,
    education,
    projects,
    skills: groundedList(data.skills, sourceText, 120),
    certifications: groundedList(data.certifications, sourceText, 300),
    languages: groundedList(data.languages, sourceText, 100),
    design: { font: 'Arial, sans-serif', spacing: 'standard', layout: 'single' },
    importedResumeText: sourceText
  };
}

function rankByJobRelevance(items = [], keywords = []) {
  const terms = keywords.map(normalizeText).filter(Boolean);
  return [...items].sort((a, b) => {
    const rank = item => {
      const { id: _id, ...rest } = item && typeof item === 'object' ? item : {};
      const text = normalizeText(JSON.stringify(rest));
      return terms.reduce((count, term) => count + (text.includes(term) ? 1 : 0), 0);
    };
    return rank(b) - rank(a);
  });
}

async function createTailoredContent(analysis, sourceContent, userId) {
  const matchedKeywords = analysis.result?.keywords?.matched || [];
  const matchedSkills = analysis.result?.skills?.matched || [];
  if (sourceContent) {
    return {
      ...sourceContent,
      experience: rankByJobRelevance(sourceContent.experience, matchedKeywords),
      projects: rankByJobRelevance(sourceContent.projects, matchedKeywords),
      skills: [...(sourceContent.skills || [])].sort((a, b) => {
        const bMatched = matchedSkills.some(skill => containsTerm(b, skill));
        const aMatched = matchedSkills.some(skill => containsTerm(a, skill));
        return Number(bMatched) - Number(aMatched);
      }),
      tailoredFor: analysis.jobTitle || '',
      sourceAnalysisId: analysis.id
    };
  }
  const sourceResumeText = analysis.sourceResumeText || '';
  const prompt = `Convert the supplied extracted resume text into the requested JSON resume structure, selecting and ordering only facts relevant to the target role. Return only JSON. Every candidate name, title, company, school, date, skill, project, summary phrase and bullet must be copied verbatim from the source text; do not paraphrase, infer, complete, or add facts. If a field is not explicitly present, leave it empty or omit it. Never add a skill from the job description to the candidate resume unless that exact skill is also present in the source resume. Include personal fields (fullName, headline, email, phone, location, website, linkedin, github), summary, experience [{role,company,location,startDate,endDate,current,bullets}], education [{degree,school,location,startDate,endDate,details}], projects [{name,link,description}], skills, certifications, languages. Target role: ${analysis.jobTitle || 'Not specified'}. Job description is only for ordering/selecting existing evidence, never as a source of candidate facts.\nSOURCE RESUME:\n${sourceResumeText}`;
  let generated;
  try {
    const output = await generateWithGemini({
      prompt,
      json: true,
      cacheScope: `ats-tailor:${userId}:${analysis.id}`,
      missingKeyMessage: 'Gemini is not configured. Add GEMINI_API_KEY to generate a structured version from an uploaded resume.'
    });
    generated = parseGeminiJson(output);
  } catch (error) {
    console.error('ATS tailoring error:', error.message);
    if (error.status === 503 || error.status === 429 || error.status === 504) throw error;
    throw Object.assign(new Error('Could not generate a grounded tailored CV. Please try again.'), { status: 502 });
  }
  return {
    ...sanitizeParsedResume(generated, sourceResumeText),
    tailoredFor: analysis.jobTitle || '',
    sourceAnalysisId: analysis.id
  };
}

export async function tailorAnalysis(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'ATS analysis not found.' });
  try {
    const { rows } = await pool.query(
      'SELECT id,user_id,source_resume_id AS "sourceResumeId",source_resume_text AS "sourceResumeText",job_title AS "jobTitle",result FROM ats_analyses WHERE id=$1 AND user_id=$2',
      [req.params.id, req.user.sub]
    );
    const analysis = rows[0];
    if (!analysis) return res.status(404).json({ message: 'ATS analysis not found.' });
    let sourceContent = null;
    if (analysis.sourceResumeId) {
      const original = await pool.query('SELECT content FROM resumes WHERE id=$1 AND user_id=$2', [analysis.sourceResumeId, req.user.sub]);
      sourceContent = original.rows[0]?.content || null;
    }
    const tailoredContent = await createTailoredContent(analysis, sourceContent, req.user.sub);
    await pool.query('UPDATE ats_analyses SET tailored_content=$1::jsonb,updated_at=NOW() WHERE id=$2 AND user_id=$3', [JSON.stringify(tailoredContent), analysis.id, req.user.sub]);
    res.json({ tailoredContent });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error('ATS tailoring error:', error.message);
    res.status(500).json({ message: 'Could not build a tailored CV version.' });
  }
}

export async function saveTailoredVersion(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'ATS analysis not found.' });
  const parsed = saveSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Enter a CV name between 1 and 160 characters.' });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: analyses } = await client.query(
      'SELECT id,job_title AS "jobTitle",tailored_content AS "tailoredContent" FROM ats_analyses WHERE id=$1 AND user_id=$2 FOR UPDATE',
      [req.params.id, req.user.sub]
    );
    const analysis = analyses[0];
    if (!analysis) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'ATS analysis not found.' });
    }
    if (!analysis.tailoredContent) {
      await client.query('ROLLBACK');
      return res.status(409).json({ message: 'Generate the tailored CV before saving a version.' });
    }
    const { rows } = await client.query(
      "INSERT INTO resumes(user_id,title,template,accent_color,content) VALUES($1,$2,'ats','#176b63',$3::jsonb) RETURNING id,title,template,accent_color AS \"accentColor\",content,created_at AS \"createdAt\",updated_at AS \"updatedAt\"",
      [req.user.sub, parsed.data.title, JSON.stringify(analysis.tailoredContent)]
    );
    await client.query(
      'INSERT INTO ats_tailored_versions(analysis_id,resume_id,user_id) VALUES($1,$2,$3)',
      [analysis.id, rows[0].id, req.user.sub]
    );
    await client.query('COMMIT');
    res.status(201).json({ resume: rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Save tailored CV error:', error);
    res.status(500).json({ message: 'Could not save this tailored CV version.' });
  } finally {
    client.release();
  }
}
