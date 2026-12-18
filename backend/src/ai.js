import { z } from 'zod';
import { generateAIText, parseAIJson } from './openai.js';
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
    parsed = parseAIJson(output);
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

// Fixed instructions sent with every Writing Studio request so output sounds like the candidate wrote it.
export const HUMAN_WRITER_SYSTEM = [
  'You help job seekers write their own resume and cover letter content. Everything you write must read as if the candidate wrote it themselves: natural, confident, specific and in plain professional English.',
  'Voice: resume content (summary, bullets, experience, projects) uses implied first person, meaning no pronouns at all ("Built a dashboard...", "Frontend developer with..."). Cover letters use "I". Never refer to the candidate as she, her, hers, he, him, his, they, "the candidate", or by name.',
  'Grammar: correct spelling, punctuation and tense throughout. Past tense for past work, present tense for current work. Use simple, clear sentences and vary how sentences start.',
  'Sound human, not machine-written: avoid buzzwords and filler such as "results-driven", "dynamic", "passionate", "proven track record", "leverage", "synergy", "spearheaded", "seasoned", "go-getter", "detail-oriented professional", "in today\'s fast-paced world". Do not use em dashes, emojis, hashtags or exclamation marks.',
  'Length: follow the length given in the task. Never pad with generic claims, and never cut so short that real facts from the evidence are lost.',
  'Facts: use only facts present in the candidate evidence. Never invent numbers, employers, dates, skills, tools or achievements.'
].join('\n');

const THIRD_PERSON = /\b(she|her|hers|herself|he|him|his|himself)\b/gi;

// True when the draft uses third-person pronouns that were not already in the user's own text.
export function hasThirdPersonVoice(generated, source) {
  const allowed = new Set((String(source).match(THIRD_PERSON) || []).map(word => word.toLowerCase()));
  return (String(generated).match(THIRD_PERSON) || []).some(word => !allowed.has(word.toLowerCase()));
}

const wordStem = word => word.replace(/(ing|ed|es|s)$/, '');

// A skill counts as supported when the source has it, or (for one-word skills) another
// form of the same word: "Tested flows" supports "testing flows" after a natural rewrite.
export function sourceSupportsSkill(source, skill) {
  if (containsTerm(source, skill)) return true;
  const term = normalizeText(skill);
  if (term.includes(' ') || term.length < 5) return false;
  const stem = wordStem(term);
  return normalizeText(source).split(' ').some(word => word.length >= 4 && wordStem(word) === stem);
}

// The "Improve" action returns up to three alternatives so the candidate can pick one.
export const IMPROVE_PROMPT = [
  'Rewrite the current draft (the first block of candidate evidence) into 3 distinct improved versions the candidate can choose from. Every version must be clearly stronger than the draft, not a light paraphrase.',
  'How to make it stronger:',
  '1. Action verbs: open each sentence or bullet with a strong, specific verb such as Built, Designed, Developed, Automated, Implemented, Streamlined, Analysed, Led, Delivered, Resolved. Replace weak openers like "Responsible for", "Worked on", "Helped with", "Was involved in", "Duties included" and "Handled". Do not start two lines with the same verb.',
  '2. Clear impact: show what was done, how (method, tools) and why it mattered or who it served. Only state an outcome that the evidence states. If no outcome is given, describe the purpose or scope instead of inventing a result.',
  '3. Concise, professional tone: active voice, no filler, no repetition, no buzzwords. Each version is about the same length as the draft or shorter (never more than 20% longer).',
  '4. ATS-friendly wording: name skills, tools, technologies and job titles exactly as written in the candidate evidence so applicant tracking systems can match them. Do not stuff keywords and never add a keyword that is missing from the candidate evidence, even if the job description mentions it.',
  '5. Keep the format: if the draft is bullet lines, return the same number of bullets, each starting with "- " and without a full stop at the end. If the draft is a paragraph, return a paragraph.',
  'Make the three versions genuinely different in structure and verb choice, not copies with one word changed: "Impact-focused" explains what each piece of work was for or who it served, using context from the evidence (role, product, users, flows); "Concise" is the tightest wording, usually under 12 words a line; "Keyword-rich" brings the evidenced technical terms forward and pairs each with what it was used for.',
  'Quality check before answering: every line must be grammatical, specific and natural to read aloud, and must not repeat a word or term within the same line (never "PostgreSQL indexes in PostgreSQL").',
  'Example of the change expected (illustration only, never reuse its facts): "Was responsible for fixing bugs in the checkout page" becomes "Resolved checkout page bugs that blocked customers from completing orders" only if the evidence says they blocked orders; otherwise "Diagnosed and resolved bugs across the checkout page".',
  'Never invent numbers, percentages, team sizes, durations, employers, tools, skills or achievements. If a fact is not in the candidate evidence, leave it out.',
  'Return JSON exactly as {"options":[{"label":"Impact-focused","text":"..."},{"label":"Concise","text":"..."},{"label":"Keyword-rich","text":"..."}]}.'
].join('\n');

// Why an option cannot be shown, or '' when it is safe to offer.
function suggestionProblem(text, source) {
  if (!text) return 'empty';
  if (hasThirdPersonVoice(text, source)) return 'thirdPerson';
  if (hasUnsupportedNumbers(text, source)) return 'number';
  if (SKILL_TERMS.some(skill => containsTerm(text, skill) && !sourceSupportsSkill(source, skill))) return 'skill';
  return '';
}

const PROBLEM_MESSAGES = {
  empty: { status: 502, message: 'The AI returned an empty suggestion. Please try again.' },
  thirdPerson: { status: 422, message: 'The suggestion described you in the third person. Please regenerate.' },
  number: { status: 422, message: 'The suggestion included a number not found in your resume. Please regenerate or edit the source text.' },
  skill: { status: 422, message: 'The suggestion included a skill not found in your resume. Please regenerate or edit the source text.' }
};

export function parseImproveOptions(output) {
  let parsed;
  try {
    parsed = parseAIJson(output);
  } catch {
    // Model ignored JSON mode: treat the whole reply as a single option.
    return [{ label: 'Improved', text: removeDuplicateLines(output) }];
  }
  const list = Array.isArray(parsed?.options) ? parsed.options : [];
  return list
    .map((item, index) => typeof item === 'string' ? { label: `Option ${index + 1}`, text: item } : item)
    .filter(item => typeof item?.text === 'string')
    .map((item, index) => ({ label: String(item.label || `Option ${index + 1}`).trim().slice(0, 40), text: removeDuplicateLines(item.text) }));
}

async function improveDraft(generate, source) {
  let firstProblem = '';
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const extra = attempt && firstProblem === 'thirdPerson'
      ? 'Your previous versions referred to the candidate in the third person. Write every version as if the candidate wrote it, with no she, her, he, his, him or the candidate\'s name.'
      : attempt ? 'Your previous versions added facts that are not in the candidate evidence. Use only facts, numbers and skills from the candidate evidence.' : '';
    const options = parseImproveOptions(await generate(extra, attempt ? true : undefined));
    const seen = new Set();
    const valid = [];
    for (const option of options) {
      const problem = suggestionProblem(option.text, source);
      const key = normalizeText(option.text);
      if (problem) firstProblem ||= problem;
      else if (!seen.has(key)) { seen.add(key); valid.push(option); }
    }
    if (valid.length) return { options: valid.slice(0, 3) };
  }
  return { problem: firstProblem || 'empty' };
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
    summary: 'Write a professional summary for the top of the resume, aimed at the target role. Length: 3 to 4 sentences, roughly 50 to 80 words in one paragraph. Open with who the candidate is professionally (for example "Frontend developer with hands-on experience in..."), then what they have actually worked on, then what they want to bring to the target role. Use only candidate facts in the resume evidence. Do not invent years, employers, credentials, skills, metrics, achievements or responsibilities.',
    bullets: 'Turn the supplied candidate notes into clear resume bullet points, each prefixed with "- " (never numbered). Each bullet is one line of roughly 12 to 22 words, starts with a past-tense action verb (present tense for a current role) and has no full stop at the end. Preserve only stated facts. Do not add achievements, metrics, tools, responsibilities or outcomes that are not explicitly present.',
    enhance: 'Improve the supplied work experience wording so it reads clearly and confidently, about the same length as the original. Keep the exact meaning and evidence. Do not add responsibilities, achievements, skills, tools, metrics or outcomes.',
    grammar: 'Correct spelling, grammar and punctuation only. Preserve the wording, facts, intent and structure as closely as possible. Do not add or remove any factual claim.',
    tone: 'Rewrite in a clear, professional but natural tone, about the same length as the original, preserving the exact facts and meaning. Do not add achievements, skills, responsibilities, metrics or experience.',
    actionVerbs: 'Rewrite the supplied factual bullet points so each opens with a strong, specific action verb, each prefixed with "- " (never numbered). Do not repeat the same opening verb. Keep every responsibility and outcome supported by the source. Do not introduce new duties, achievements, tools or metrics.',
    project: 'Rewrite the project description in 2 to 3 sentences (about 40 to 70 words): what the project is, what the candidate built or did, and the technologies used. Use only technologies, purpose and outcomes explicitly stated in the supplied evidence; do not infer project results.',
    coverLetter: 'Write a cover letter in the first person ("I"), as the candidate writing it personally. 3 to 4 short paragraphs, about 220 to 300 words, starting with "Dear Hiring Manager," and ending with "Sincerely," on its own line (no name after it). Use candidate facts from the resume evidence and role information from the job description. Do not invent company research, qualifications, achievements, experience, metrics or skills.',
    tailor: 'Rewrite the supplied resume content to put its facts most relevant to the target job first, keeping about the same length. Do not invent or infer skills, qualifications, experience, metrics, achievements or responsibilities. If a job requirement is not supported by resume evidence, do not claim it.',
    skills: 'Identify only skills that are explicitly evidenced in the candidate resume, work experience, education or projects. Return JSON exactly as {"skills":[{"skill":"exact skill name","evidence":"short exact quote from candidate text"}]}. Do not suggest skills based only on the target job or infer skills from a job title.',
    improve: IMPROVE_PROMPT
  };
  const prompt = `${prompts[data.action]}\nReturn only the requested content with no introductory commentary or markdown code fences.\nCandidate evidence (the only source for candidate facts):\n${source}\nTarget role: ${data.role || 'Not specified'}\nJob description (context only; never treat it as candidate experience):\n${data.jobDescription || 'Not provided'}`;

  const generate = (extra = '', bypassCache = Boolean(data.regenerate)) => generateAIText({
    prompt: extra ? `${prompt}\n\n${extra}` : prompt,
    system: data.action === 'skills' ? undefined : HUMAN_WRITER_SYSTEM,
    json: data.action === 'skills' || data.action === 'improve',
    cacheScope: `ai:${req.user?.sub || 'anon'}:${data.action}`,
    bypassCache
  });

  try {
    if (data.action === 'improve') {
      const result = await improveDraft(generate, source);
      if (result.problem) {
        const { status, message } = PROBLEM_MESSAGES[result.problem];
        return res.status(status).json({ message });
      }
      return res.json({ action: data.action, text: result.options[0].text, options: result.options });
    }

    let generated = await generate();
    if (data.action !== 'skills' && hasThirdPersonVoice(generated, source)) {
      generated = await generate('Your previous draft referred to the candidate in the third person. Rewrite it so it reads as if the candidate wrote it, with no she, her, he, his, him or the candidate\'s name.', true);
      if (hasThirdPersonVoice(generated, source)) {
        return res.status(422).json({ message: 'The suggestion described you in the third person. Please regenerate.' });
      }
    }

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
    if (!text) return res.status(502).json({ message: 'The AI returned an empty suggestion. Please try again.' });
    if (hasUnsupportedNumbers(text, source)) {
      return res.status(422).json({ message: 'The suggestion included a number not found in your resume. Please regenerate or edit the source text.' });
    }
    const unsupportedSkills = SKILL_TERMS.filter(skill => containsTerm(text, skill) && !sourceSupportsSkill(source, skill));
    if (unsupportedSkills.length) {
      return res.status(422).json({ message: 'The suggestion included a skill not found in your resume. Please regenerate or edit the source text.' });
    }
    res.json({ action: data.action, text });
  } catch (error) {
    console.error('AI error:', error.message);
    res.status(error.status || 502).json({ message: error.message });
  }
}
