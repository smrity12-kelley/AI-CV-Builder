import crypto from 'node:crypto';
import { z } from 'zod';
import { pool } from './db.js';
import { calculateAtsAnalysis, resumeContentToText } from './ats-scoring.js';
import { generateWithGemini, parseGeminiJson } from './gemini.js';
import { isUuid } from './validation.js';

const gapSchema = z.object({
  resumeId: z.uuid(),
  jobDescription: z.string().trim().min(40).max(20000)
});
const progressSchema = z.object({ completed: z.boolean() });
const roadmapSchema = z.object({
  tasks: z.array(z.object({
    skill: z.string().trim().min(2).max(100),
    week: z.number().int().min(1).max(16),
    title: z.string().trim().min(5).max(160),
    description: z.string().trim().min(10).max(800),
    practiceProject: z.string().trim().min(5).max(240)
  })).max(40)
});

export async function analyzeCareerGap(req, res) {
  const parsed = gapSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Choose a saved CV and provide a job description.' });
  try {
    const { rows } = await pool.query('SELECT id,content FROM resumes WHERE id=$1 AND user_id=$2', [parsed.data.resumeId, req.user.sub]);
    if (!rows[0]) return res.status(404).json({ message: 'CV not found.' });
    const resumeText = resumeContentToText(rows[0].content);
    if (resumeText.length < 40) return res.status(422).json({ message: 'This CV needs more content before a career gap can be analyzed.' });
    const analysis = calculateAtsAnalysis({ resumeText, jobDescription: parsed.data.jobDescription, content: rows[0].content });
    const missingSkills = analysis.skills.missing;
    let tasks = [];
    if (missingSkills.length) {
      const prompt = `Create exactly one practical learning and project roadmap step for each of these missing job skills: ${JSON.stringify(missingSkills)}. Candidate evidence: ${resumeText.slice(0, 10000)}. Job description: ${parsed.data.jobDescription}. The roadmap must be educational recommendations, never imply the candidate already has these skills. Return JSON only: {"tasks":[{"skill":"exact skill from the supplied missing list","week":1,"title":"...","description":"...","practiceProject":"..."}]}. Use a realistic sequence of weeks across all skills. Do not invent course links, providers, credentials, or job requirements.`;
      let generated;
      try {
        const output = await generateWithGemini({
          prompt,
          json: true,
          cacheScope: `career:${req.user.sub}:${rows[0].id}`,
          missingKeyMessage: 'Gemini is not configured. Add GEMINI_API_KEY to generate learning recommendations.'
        });
        generated = parseGeminiJson(output);
      } catch (error) {
        console.error('Career roadmap generation error:', error.message);
        return res.status(error.status || 502).json({
          message: error.status === 503 || error.status === 429 || error.status === 504
            ? error.message
            : 'Could not generate learning recommendations. Please try again.'
        });
      }
      const valid = roadmapSchema.safeParse(generated);
      if (!valid.success) return res.status(502).json({ message: 'The generated roadmap was incomplete. Please try again.' });
      const allowedSkills = new Map(missingSkills.map(skill => [skill.toLowerCase(), skill]));
      tasks = valid.data.tasks.map(task => {
        const skill = allowedSkills.get(task.skill.toLowerCase());
        return skill ? { id: crypto.randomUUID(), ...task, skill, completed: false, completedAt: null } : null;
      }).filter(Boolean);
      if (tasks.length !== missingSkills.length || new Set(tasks.map(task => task.skill.toLowerCase())).size !== missingSkills.length) {
        return res.status(502).json({ message: 'The generated roadmap did not cover each identified skill gap. Please retry.' });
      }
    }

    const targetRole = analysis.jobTitle.target || parsed.data.jobDescription.split(/\r?\n/).find(Boolean)?.slice(0, 160) || 'Target role';
    const { rows: saved } = await pool.query(
      'INSERT INTO career_roadmaps(user_id,source_resume_id,target_role,job_description,analysis,missing_skills,tasks) VALUES($1,$2,$3,$4,$5::jsonb,$6::jsonb,$7::jsonb) RETURNING id,created_at AS "createdAt"',
      [req.user.sub, rows[0].id, targetRole, parsed.data.jobDescription, JSON.stringify(analysis), JSON.stringify(missingSkills), JSON.stringify(tasks)]
    );
    res.status(201).json({
      roadmap: {
        id: saved[0].id,
        createdAt: saved[0].createdAt,
        targetRole,
        analysis,
        missingSkills,
        tasks
      }
    });
  } catch (error) {
    console.error('Career gap analysis error:', error.message);
    res.status(500).json({ message: 'Could not create the career roadmap.' });
  }
}

export async function listCareerRoadmaps(req, res) {
  try {
    const { rows } = await pool.query(
      'SELECT id,source_resume_id AS "sourceResumeId",target_role AS "targetRole",analysis,missing_skills AS "missingSkills",tasks,created_at AS "createdAt",updated_at AS "updatedAt" FROM career_roadmaps WHERE user_id=$1 ORDER BY created_at DESC LIMIT 20',
      [req.user.sub]
    );
    res.json({ roadmaps: rows });
  } catch (error) {
    console.error('Career roadmap history error:', error.message);
    res.status(500).json({ message: 'Could not load career roadmaps.' });
  }
}

export async function updateRoadmapTask(req, res) {
  if (!isUuid(req.params.id) || !isUuid(req.params.taskId)) {
    return res.status(404).json({ message: 'Learning goal not found.' });
  }
  const parsed = progressSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Choose whether this learning goal is complete.' });
  try {
    const { rows } = await pool.query('SELECT id,tasks FROM career_roadmaps WHERE id=$1 AND user_id=$2', [req.params.id, req.user.sub]);
    if (!rows[0]) return res.status(404).json({ message: 'Career roadmap not found.' });
    let found = false;
    const existingTasks = Array.isArray(rows[0].tasks) ? rows[0].tasks : [];
    const tasks = existingTasks.map(task => {
      if (task.id !== req.params.taskId) return task;
      found = true;
      return { ...task, completed: parsed.data.completed, completedAt: parsed.data.completed ? new Date().toISOString() : null };
    });
    if (!found) return res.status(404).json({ message: 'Learning goal not found.' });
    await pool.query('UPDATE career_roadmaps SET tasks=$1::jsonb,updated_at=NOW() WHERE id=$2 AND user_id=$3', [JSON.stringify(tasks), req.params.id, req.user.sub]);
    res.json({ tasks });
  } catch (error) {
    console.error('Career roadmap progress error:', error.message);
    res.status(500).json({ message: 'Could not update learning goal progress.' });
  }
}
