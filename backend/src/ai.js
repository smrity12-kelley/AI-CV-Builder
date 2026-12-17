import { z } from 'zod';
import { generateWithGemini, parseGeminiJson } from './gemini.js';
import { SKILL_TERMS, containsTerm, hasUnsupportedNumbers, normalizeText } from './text-matching.js';

const actions = ['summary', 'bullets', 'enhance', 'grammar', 'tone', 'actionVerbs', 'project', 'coverLetter', 'tailor', 'skills', 'improve'];
const inputSchema = z.object({
  action: z.enum(actions),
  text: z.string().trim().min(3).max(10000),
  role: z.string().trim().max(160).optional(),
  experience: z.string().trim().max(12000).optional(),
  jobDescription: z.string().trim().max(8000).optional(),
  regenerate: z.boolean().optional()
});

function stripMarkdownFences(text) {
  return String(text || '')
    .replace(/^```(?:[a-z]+)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
}

function removeDuplicateLines(text) {
  const seen = new Set();
  return stripMarkdownFences(text).split(/\r?\n/).map(line => line.trim()).filter(line => {
    const key = normalizeText(line.replace(/^[-*•\d.)\s]+/, ''));
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).join('\n').trim();
}

function parseSkillSuggestions(output, source) {
  let parsed;
  try {
    parsed = parseGeminiJson(output);
  } catch {
    throw Object.assign(new Error('The AI returned an unreadable skills response. Please regenerate.'), { status: 502 });
  }
  const suggestions = Array.isArray(parsed.skills) ? parsed.skills : [];
  const seen = new Set();
  return suggestions.filter(item => {
    if (typeof item?.skill !== 'string' || typeof item?.evidence !== 'string') return false;
    const skill = item.skill.trim();
    const evidence = item.evidence.trim();
    const normalizedSkill = normalizeText(skill);
    if (!normalizedSkill || !containsTerm(source, skill) || !normalizeText(evidence) || !containsTerm(source, evidence) || !containsTerm(evidence, skill)) {
      return false;
    }
    if (seen.has(normalizedSkill)) return false;
    seen.add(normalizedSkill);
    return true;
  }).map(item => ({ skill: item.skill.trim(), evidence: item.evidence.trim() }));
}

export async function generateAI(req, res) {
  const parsed = inputSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Choose an AI action and provide the resume content it should use.' });
  const data = parsed.data;
  if (['coverLetter', 'tailor'].includes(data.action) && !data.jobDescription) {
    return res.status(400).json({ message: 'Add a job description before generating job-specific content.' });
  }

  const source = [data.text, data.experience].filter(Boolean).join('\n');
  const prompts = {
    summary: 'Write a concise, ATS-readable professional summary (3-4 sentences) for the target role. Use only candidate facts in the resume evidence. Do not invent years, employers, credentials, skills, metrics, achievements or responsibilities.',
    bullets: 'Turn the supplied candidate notes into clear resume bullet points prefixed with "- " (never use numbered lists). Preserve only stated facts. Do not add achievements, metrics, tools, responsibilities or outcomes that are not explicitly present.',
    enhance: 'Improve the supplied work experience wording for clarity and impact. Keep the exact meaning and evidence. Do not add responsibilities, achievements, skills, tools, metrics or outcomes.',
    grammar: 'Correct spelling, grammar and punctuation only. Preserve the wording, facts, intent and structure as closely as possible. Do not add or remove any factual claim.',
    tone: 'Rewrite in a concise, professional tone while preserving the exact facts and meaning. Do not add achievements, skills, responsibilities, metrics or experience.',
    actionVerbs: 'Suggest stronger action-verb openings for the supplied factual bullet points prefixed with "- " (never use numbered lists). Keep every responsibility and outcome supported by the source. Do not introduce new duties, achievements, tools or metrics.',
    project: 'Improve the project description for clarity and professional presentation. Use only technologies, purpose and outcomes explicitly stated in the supplied evidence; do not infer project results.',
    coverLetter: 'Write a concise, tailored cover letter using candidate facts from the resume evidence and role information from the supplied job description. Do not invent company research, qualifications, achievements, experience, metrics or skills. Avoid claims the candidate evidence does not support.',
    tailor: 'Rewrite the supplied resume content to emphasize only its facts most relevant to the target job. Do not invent or infer skills, qualifications, experience, metrics, achievements or responsibilities. If a job requirement is not supported by resume evidence, do not claim it.',
    skills: 'Identify only skills that are explicitly evidenced in the candidate resume, work experience, education or projects. Return JSON exactly as {"skills":[{"skill":"exact skill name","evidence":"short exact quote from candidate text"}]}. Do not suggest skills based only on the target job or infer skills from a job title.',
    improve: 'Improve the current draft for readability and professional impact. Preserve its exact factual meaning and do not add skills, numbers, achievements or responsibilities.'
  };
  const prompt = `${prompts[data.action]}\nReturn only the requested content with no introductory commentary or markdown code fences.\nCandidate evidence (the only source for candidate facts):\n${source}\nTarget role: ${data.role || 'Not specified'}\nJob description (context only; never treat it as candidate experience):\n${data.jobDescription || 'Not provided'}`;

  try {
    const generated = await generateWithGemini({
      prompt,
      json: data.action === 'skills',
      cacheScope: `ai:${req.user?.sub || 'anon'}:${data.action}`,
      bypassCache: Boolean(data.regenerate)
    });

    if (data.action === 'skills') {
      const skills = parseSkillSuggestions(generated, source);
      return res.json({
        action: data.action,
        skills,
        text: skills.length
          ? skills.map(item => `Skill: ${item.skill}\nEvidence: ${item.evidence}`).join('\n\n')
          : 'No additional skills could be verified directly from the resume evidence.'
      });
    }

    const text = removeDuplicateLines(generated);
    if (!text) return res.status(502).json({ message: 'Gemini returned an empty suggestion. Please try again.' });
    if (hasUnsupportedNumbers(text, source)) {
      return res.status(422).json({ message: 'The suggestion included a number not found in your resume. Please regenerate or edit the source text.' });
    }
    const unsupportedSkills = SKILL_TERMS.filter(skill => containsTerm(text, skill) && !containsTerm(source, skill));
    if (unsupportedSkills.length) {
      return res.status(422).json({ message: 'The suggestion included a skill not found in your resume. Please regenerate or edit the source text.' });
    }
    res.json({ action: data.action, text });
  } catch (error) {
    console.error('Gemini error:', error.message);
    res.status(error.status || 502).json({ message: error.message });
  }
}
