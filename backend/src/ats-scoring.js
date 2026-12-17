import { SKILL_TERMS, containsTerm, normalizeText } from './text-matching.js';

const STOP_WORDS = new Set('a an and are as at be by for from in into is it of on or our the to with will you your we this that their they role work team skills experience candidate looking including required preferred strong ability using responsibilities requirements qualifications minimum position opportunity company benefits salary apply must should able also such etc than about other what which when where who how can may plus bonus'.split(' '));
const EDUCATION_TERMS = ['phd', 'doctorate', 'master', 'mba', 'bachelor', 'b.sc', 'b.s.', 'b.tech', 'b.e.', 'bca', 'mca', 'diploma'];
const PRESERVED_SLASH_TOKENS = new Set(['ci/cd', 'ui/ux']);
const OMITTED_CONTENT_KEYS = new Set(['design', 'id', 'sourceAnalysisId', 'tailoredFor']);

function normalized(text) {
  return ` ${normalizeText(text)} `;
}

function includesTerm(text, term) {
  return containsTerm(text, term);
}

function getJobTitle(text) {
  const labeled = text.match(/(?:job\s+title|position(?:\s+title)?|role)\s*[:\-]\s*([^\r\n]+)/i);
  if (labeled) return labeled[1].trim().slice(0, 120);
  const firstLine = text.split(/\r?\n/).map(line => line.trim()).find(Boolean) || '';
  return firstLine.length <= 80 && !/[.!?]$/.test(firstLine) ? firstLine : '';
}

function getKeywords(text) {
  const ranked = new Map();
  for (const match of text.toLowerCase().matchAll(/[a-z][a-z0-9+#.\/-]{2,}/g)) {
    const raw = match[0].replace(/[./-]+$/g, '');
    const parts = raw.includes('/') && !PRESERVED_SLASH_TOKENS.has(raw) ? raw.split('/') : [raw];
    for (const part of parts) {
      const word = part.replace(/^[./-]+|[./-]+$/g, '');
      if (word.length >= 2 && !STOP_WORDS.has(word)) {
        ranked.set(word, (ranked.get(word) || 0) + 1);
      }
    }
  }
  const frequent = [...ranked.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([word]) => word);
  const explicitSkills = SKILL_TERMS.filter(skill => includesTerm(text, skill));
  return [...new Set([...explicitSkills, ...frequent])].slice(0, 18);
}

function extractYears(text) {
  const match = text.match(/(\d{1,2})\+?\s*(?:years?|yrs?)(?:\s+of)?\s+(?:(?:professional|relevant|hands-on|practical|industry|work|software|engineering|development|related|prior|total)\s+){0,2}experience/i);
  return match ? Number(match[1]) : null;
}

function yearsFromExperience(experience = []) {
  const periods = experience.map(item => {
    if (!/^\d{4}-\d{2}$/.test(item.startDate || '')) return null;
    const [startYear, startMonth] = item.startDate.split('-').map(Number);
    const start = startYear * 12 + startMonth - 1;
    let end;
    if (item.current) {
      const now = new Date();
      end = now.getUTCFullYear() * 12 + now.getUTCMonth();
    } else if (/^\d{4}-\d{2}$/.test(item.endDate || '')) {
      const [endYear, endMonth] = item.endDate.split('-').map(Number);
      end = endYear * 12 + endMonth - 1;
    } else return null;
    if (end < start) return null;
    return [start, end];
  }).filter(Boolean).sort((a, b) => a[0] - b[0]);
  if (!periods.length) return null;
  const merged = [];
  for (const period of periods) {
    const last = merged[merged.length - 1];
    if (last && period[0] <= last[1]) last[1] = Math.max(last[1], period[1]);
    else merged.push([...period]);
  }
  const months = merged.reduce((sum, [start, end]) => sum + end - start, 0);
  return Math.floor(months / 12);
}

function component(score, weight, detail) {
  return { score, weight, ...detail };
}

export function calculateAtsAnalysis({ resumeText, jobDescription, content = null }) {
  const keywords = getKeywords(jobDescription);
  const matchedKeywords = keywords.filter(keyword => includesTerm(resumeText, keyword));
  const missingKeywords = keywords.filter(keyword => !includesTerm(resumeText, keyword));
  const requestedSkills = SKILL_TERMS.filter(skill => includesTerm(jobDescription, skill));
  const matchedSkills = requestedSkills.filter(skill => includesTerm(resumeText, skill));
  const missingSkills = requestedSkills.filter(skill => !includesTerm(resumeText, skill));
  const candidateTitle = content?.personal?.headline || (resumeText.match(/(?:professional\s+title|current\s+role|job\s+title)\s*[:\-]\s*([^\r\n]+)/i)?.[1] || '');
  const jobTitle = getJobTitle(jobDescription);
  const titleWords = jobTitle ? normalized(jobTitle).trim().split(' ').filter(Boolean) : [];
  const candidateWords = candidateTitle ? normalized(candidateTitle).trim().split(' ').filter(Boolean) : [];
  const matchedTitleWords = titleWords.filter(word => candidateWords.includes(word));
  const titleScore = titleWords.length && candidateWords.length
    ? Math.round((matchedTitleWords.length / titleWords.length) * 100)
    : null;

  const requiredYears = extractYears(jobDescription);
  const candidateYears = content?.experience?.length
    ? yearsFromExperience(content.experience) ?? extractYears(resumeText)
    : extractYears(resumeText);
  const experienceScore = requiredYears !== null && candidateYears !== null
    ? Math.min(100, Math.round((candidateYears / requiredYears) * 100))
    : null;

  const educationRequirements = EDUCATION_TERMS.filter(term => includesTerm(jobDescription, term));
  const candidateEducation = content?.education?.map(item => [item.degree, item.school, item.details].filter(Boolean).join(' ')).join(' ') || resumeText;
  const educationScore = educationRequirements.length
    ? Math.round((educationRequirements.filter(term => includesTerm(candidateEducation, term)).length / educationRequirements.length) * 100)
    : null;

  const scoreBreakdown = {
    keywords: component(keywords.length ? Math.round((matchedKeywords.length / keywords.length) * 100) : null, 55, {
      label: 'Keywords', matched: matchedKeywords.length, total: keywords.length,
      explanation: 'Matched job-description keywords divided by the total selected keywords.'
    }),
    jobTitle: component(titleScore, 20, {
      label: 'Job title', matched: matchedTitleWords.length, total: titleWords.length,
      candidateTitle: candidateTitle || null, targetTitle: jobTitle || null,
      explanation: 'Overlap between explicit title words in the resume and job description.'
    }),
    experience: component(experienceScore, 15, {
      label: 'Experience', candidateYears, requiredYears,
      explanation: requiredYears === null ? 'No explicit minimum years were found in the job description.' : 'Compares detected years only; this does not assess seniority or quality.'
    }),
    education: component(educationScore, 10, {
      label: 'Education', matched: educationRequirements.filter(term => includesTerm(candidateEducation, term)),
      required: educationRequirements,
      explanation: educationRequirements.length ? 'Compares education terms explicitly stated in the job description.' : 'No explicit education requirement was detected.'
    })
  };
  const applicable = Object.values(scoreBreakdown).filter(item => item.score !== null);
  const availableWeight = applicable.reduce((sum, item) => sum + item.weight, 0);
  const score = availableWeight
    ? Math.round(applicable.reduce((sum, item) => sum + item.score * item.weight, 0) / availableWeight)
    : null;

  const recommendations = [];
  if (missingSkills.length) recommendations.push(`If you have hands-on experience with ${missingSkills.slice(0, 4).join(', ')}, add the specific evidence to your CV. Do not list skills you do not have.`);
  if (missingKeywords.length) recommendations.push(`Review the missing terms (${missingKeywords.slice(0, 5).join(', ')}) and include them only where your experience supports them.`);
  if (titleScore !== null && titleScore < 50) recommendations.push('Consider aligning your headline with the target role if it accurately reflects your experience.');
  if (requiredYears !== null && candidateYears === null) recommendations.push('Make relevant dates or years of experience clear so recruiters can assess your experience accurately.');
  if (educationRequirements.length && educationScore === 0) recommendations.push('Make your relevant education or equivalent qualification clear if you meet the stated requirement.');
  recommendations.push('Use standard section headings and concise, evidence-based bullet points. ATS systems vary; this estimate cannot predict screening or selection.');

  return {
    score,
    scoreLabel: 'Evidence-based compatibility estimate',
    scoreMethod: 'A weighted average of available keyword (55%), title (20%), experience (15%), and education (10%) comparisons. Categories without explicit evidence are excluded and remaining weights are proportionally normalized.',
    scoreBreakdown,
    keywords: { matched: matchedKeywords, missing: missingKeywords },
    skills: { matched: matchedSkills, missing: missingSkills },
    jobTitle: { target: jobTitle || null, candidate: candidateTitle || null },
    experience: { candidateYears, requiredYears },
    education: { matched: scoreBreakdown.education.matched, required: educationRequirements },
    recommendations: [...new Set(recommendations)]
  };
}

export function resumeContentToText(content) {
  const strings = [];
  function collect(value, key = '') {
    if (OMITTED_CONTENT_KEYS.has(key)) return;
    if (typeof value === 'string') {
      if (value.trim()) strings.push(value.trim());
      return;
    }
    if (Array.isArray(value)) return value.forEach(item => collect(item));
    if (value && typeof value === 'object') Object.entries(value).forEach(([childKey, child]) => collect(child, childKey));
  }
  collect(content);
  return strings.join('\n').slice(0, 30000);
}
