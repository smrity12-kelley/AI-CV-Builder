import crypto from 'node:crypto';
import { z } from 'zod';
import { pool } from './db.js';
import { resumeContentToText } from './ats-scoring.js';
import { generateWithGemini, parseGeminiJson } from './gemini.js';
import { SKILL_TERMS, containsTerm, hasUnsupportedNumbers } from './text-matching.js';
import { isUuid } from './validation.js';

const generateSchema = z.object({
  resumeId: z.uuid(),
  jobDescription: z.string().trim().min(40).max(20000),
  questionCount: z.number().int().min(6).max(12).default(6)
});
const answerSchema = z.object({
  answers: z.array(z.object({ questionId: z.uuid(), answer: z.string().max(4000) })).max(12)
});
const questionSchema = z.object({
  questions: z.array(z.object({
    type: z.enum(['technical', 'hr', 'scenario']),
    question: z.string().trim().min(12).max(700),
    sampleAnswer: z.string().max(2500),
    focusArea: z.string().trim().min(2).max(120)
  })).min(6).max(12)
});
const feedbackSchema = z.object({
  overallScore: z.number().int().min(0).max(100),
  summary: z.string().trim().min(10).max(1000),
  strengths: z.array(z.string().trim().min(4).max(300)).max(8),
  improvements: z.array(z.string().trim().min(4).max(400)).max(8),
  answers: z.array(z.object({
    questionId: z.uuid(),
    score: z.number().int().min(0).max(100),
    feedback: z.string().trim().min(10).max(700),
    suggestedNextStep: z.string().trim().min(5).max(500)
  })).max(12)
});

function hasUnsupportedSkill(text, evidence) {
  return SKILL_TERMS.some(skill => containsTerm(text, skill) && !containsTerm(evidence, skill));
}

export async function generateInterview(req, res) {
  const parsed = generateSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Choose a saved CV and provide a job description.' });
  try {
    const { rows } = await pool.query('SELECT id,content FROM resumes WHERE id=$1 AND user_id=$2', [parsed.data.resumeId, req.user.sub]);
    if (!rows[0]) return res.status(404).json({ message: 'CV not found.' });
    const resumeText = resumeContentToText(rows[0].content);
    if (resumeText.length < 40) return res.status(422).json({ message: 'Add more factual resume content before generating interview questions.' });
    const prompt = `Generate ${parsed.data.questionCount} interview questions across technical, HR/behavioral, and scenario types for this target role. Include a short sampleAnswer for each, grounded only in the candidate resume evidence. If the CV has no factual example for a question, return an empty sampleAnswer. Never invent candidate experience, skills, achievements, metrics, qualifications, company research, or outcomes. Return JSON only: {"questions":[{"type":"technical|hr|scenario","question":"...","sampleAnswer":"...","focusArea":"..."}]}. Candidate resume evidence:\n${resumeText.slice(0, 10000)}\nJob description (question context only):\n${parsed.data.jobDescription}`;
    let generated;
    try {
      const output = await generateWithGemini({
        prompt,
        json: true,
        cacheScope: `interview-gen:${req.user.sub}:${rows[0].id}`,
        missingKeyMessage: 'Gemini is not configured. Add GEMINI_API_KEY to generate interview preparation.'
      });
      generated = parseGeminiJson(output);
    } catch (error) {
      if (error.status === 503 || error.status === 429 || error.status === 504) {
        return res.status(error.status).json({ message: error.message });
      }
      console.error('Interview question generation error:', error.message);
      return res.status(502).json({ message: 'Could not generate interview questions. Please try again.' });
    }
    const valid = questionSchema.safeParse(generated);
    if (!valid.success) return res.status(502).json({ message: 'The generated interview set was incomplete. Please try again.' });
    const questions = valid.data.questions.slice(0, parsed.data.questionCount).map(question => ({
      id: crypto.randomUUID(),
      ...question,
      sampleAnswer: hasUnsupportedNumbers(question.sampleAnswer, resumeText) || hasUnsupportedSkill(question.sampleAnswer, resumeText)
        ? ''
        : question.sampleAnswer
    }));
    if (!['technical', 'hr', 'scenario'].every(type => questions.some(question => question.type === type))) {
      return res.status(502).json({ message: 'The generated set did not include technical, HR and scenario questions. Please regenerate.' });
    }
    const targetRole = parsed.data.jobDescription.split(/\r?\n/).find(Boolean)?.slice(0, 160) || 'Target role';
    const { rows: saved } = await pool.query(
      'INSERT INTO interview_sessions(user_id,source_resume_id,target_role,job_description,questions) VALUES($1,$2,$3,$4,$5::jsonb) RETURNING id,created_at AS "createdAt"',
      [req.user.sub, rows[0].id, targetRole, parsed.data.jobDescription, JSON.stringify(questions)]
    );
    res.status(201).json({ session: { id: saved[0].id, createdAt: saved[0].createdAt, targetRole, questions } });
  } catch (error) {
    console.error('Interview preparation error:', error.message);
    res.status(error.status || 500).json({ message: error.message || 'Could not create interview preparation.' });
  }
}

export async function listInterviews(req, res) {
  try {
    const { rows } = await pool.query(
      'SELECT id,source_resume_id AS "sourceResumeId",target_role AS "targetRole",feedback,created_at AS "createdAt",updated_at AS "updatedAt" FROM interview_sessions WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20',
      [req.user.sub]
    );
    res.json({ sessions: rows });
  } catch (error) {
    console.error('Interview history error:', error.message);
    res.status(500).json({ message: 'Could not load interview history.' });
  }
}

export async function getInterview(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'Interview session not found.' });
  try {
    const { rows } = await pool.query(
      'SELECT id,source_resume_id AS "sourceResumeId",target_role AS "targetRole",job_description AS "jobDescription",questions,answers,feedback,created_at AS "createdAt",updated_at AS "updatedAt" FROM interview_sessions WHERE id=$1 AND user_id=$2',
      [req.params.id, req.user.sub]
    );
    if (!rows[0]) return res.status(404).json({ message: 'Interview session not found.' });
    res.json({ session: rows[0] });
  } catch (error) {
    console.error('Interview session lookup error:', error.message);
    res.status(500).json({ message: 'Could not load this interview session.' });
  }
}

export async function saveInterviewAnswers(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'Interview session not found.' });
  const parsed = answerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Provide answers in the expected format.' });
  try {
    const { rows } = await pool.query('SELECT questions FROM interview_sessions WHERE id=$1 AND user_id=$2', [req.params.id, req.user.sub]);
    if (!rows[0]) return res.status(404).json({ message: 'Interview session not found.' });
    const questionIds = new Set((rows[0].questions || []).map(question => question.id));
    if (parsed.data.answers.some(answer => !questionIds.has(answer.questionId))) return res.status(400).json({ message: 'An answer references a question outside this interview.' });
    const { rows: saved } = await pool.query(
      'UPDATE interview_sessions SET answers=$1::jsonb,updated_at=NOW() WHERE id=$2 AND user_id=$3 RETURNING answers,updated_at AS "updatedAt"',
      [JSON.stringify(parsed.data.answers), req.params.id, req.user.sub]
    );
    res.json({ answers: saved[0].answers, updatedAt: saved[0].updatedAt });
  } catch (error) {
    console.error('Interview answer save error:', error.message);
    res.status(500).json({ message: 'Could not save interview answers.' });
  }
}

export async function evaluateInterview(req, res) {
  if (!isUuid(req.params.id)) return res.status(404).json({ message: 'Interview session not found.' });
  try {
    const { rows } = await pool.query(
      'SELECT i.id,i.source_resume_id AS "sourceResumeId",i.target_role AS "targetRole",i.job_description AS "jobDescription",i.questions,i.answers,r.content FROM interview_sessions i LEFT JOIN resumes r ON r.id=i.source_resume_id AND r.user_id=i.user_id WHERE i.id=$1 AND i.user_id=$2',
      [req.params.id, req.user.sub]
    );
    const session = rows[0];
    if (!session) return res.status(404).json({ message: 'Interview session not found.' });
    const answers = new Map((session.answers || []).map(answer => [answer.questionId, answer.answer]));
    const answered = (session.questions || []).filter(question => (answers.get(question.id) || '').trim());
    if (!answered.length) return res.status(400).json({ message: 'Answer at least one interview question before evaluation.' });
    const transcript = answered.map(question => ({
      questionId: question.id, type: question.type, question: question.question,
      candidateAnswer: answers.get(question.id), sampleAnswer: question.sampleAnswer || null,
      focusArea: question.focusArea
    }));
    const resumeText = resumeContentToText(session.content || {});
    const prompt = `Evaluate these candidate interview answers using a consistent rubric: relevance, clarity, specific evidence, and structure. Return JSON only: {"overallScore":0,"summary":"...","strengths":["..."],"improvements":["..."],"answers":[{"questionId":"...","score":0,"feedback":"...","suggestedNextStep":"..."}]}. Include a feedback item for every supplied questionId. Do not invent candidate experience, metrics, or facts. Identify missing evidence as missing, not as a factual weakness. Job role: ${session.targetRole}\nJob description: ${session.jobDescription}\nCandidate resume evidence: ${resumeText.slice(0, 10000)}\nCandidate responses: ${JSON.stringify(transcript.map(item => ({ questionId: item.questionId, type: item.type, question: item.question, answer: item.candidateAnswer, focusArea: item.focusArea })))}`;
    let feedback;
    try {
      const output = await generateWithGemini({
        prompt,
        json: true,
        cacheScope: `interview-eval:${req.user.sub}:${session.id}`,
        missingKeyMessage: 'Gemini is not configured. Add GEMINI_API_KEY to evaluate interview answers.'
      });
      feedback = feedbackSchema.parse(parseGeminiJson(output));
    } catch (error) {
      if (error.status === 503 || error.status === 429 || error.status === 504) {
        return res.status(error.status).json({ message: error.message });
      }
      console.error('Interview evaluation error:', error.message);
      return res.status(502).json({ message: 'Could not evaluate these answers. Please try again.' });
    }
    const submittedIds = new Set(answered.map(question => question.id));
    const feedbackIds = new Set(feedback.answers.map(item => item.questionId));
    if (feedback.answers.length !== answered.length || feedbackIds.size !== answered.length || feedback.answers.some(item => !submittedIds.has(item.questionId))) {
      return res.status(502).json({ message: 'The evaluation did not correspond to your submitted answers. Please retry.' });
    }
    await pool.query('UPDATE interview_sessions SET feedback=$1::jsonb,updated_at=NOW() WHERE id=$2 AND user_id=$3', [JSON.stringify(feedback), session.id, req.user.sub]);
    res.json({ feedback });
  } catch (error) {
    console.error('Interview evaluation request error:', error.message);
    res.status(500).json({ message: 'Could not evaluate this interview session.' });
  }
}
