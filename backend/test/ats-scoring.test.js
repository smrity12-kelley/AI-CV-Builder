import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateAtsAnalysis, resumeContentToText } from '../src/ats-scoring.js';

test('ATS report scores only evidence-backed categories and identifies missing skills', () => {
  const content = {
    personal: { headline: 'Software Developer' },
    experience: [{
      role: 'Software Developer',
      company: 'Example Co',
      startDate: '2021-01',
      endDate: '2024-01',
      bullets: ['Built React and Node.js services']
    }],
    education: [{ degree: 'Bachelor of Computer Science', school: 'Example University' }],
    skills: ['React', 'Node.js', 'SQL']
  };
  const result = calculateAtsAnalysis({
    resumeText: 'Software Developer. Built React and Node.js services. Bachelor of Computer Science. SQL.',
    jobDescription: 'Software Developer\nRequired skills: React, Node.js, SQL, Kubernetes. Bachelor degree. 3 years of experience.',
    content
  });
  assert.equal(result.scoreBreakdown.jobTitle.score, 100);
  assert.equal(result.scoreBreakdown.experience.candidateYears, 3);
  assert.equal(result.scoreBreakdown.education.score, 100);
  assert.deepEqual(result.skills.matched, ['react', 'node.js', 'sql']);
  assert.deepEqual(result.skills.missing, ['kubernetes']);
  assert.equal(result.score, Math.round(
    (result.scoreBreakdown.keywords.score * 55 + result.scoreBreakdown.jobTitle.score * 20 +
      result.scoreBreakdown.experience.score * 15 + result.scoreBreakdown.education.score * 10) / 100
  ));
});

test('ATS score excludes categories without explicit supporting evidence', () => {
  const result = calculateAtsAnalysis({
    resumeText: 'Experienced professional with clear communication and collaborative work.',
    jobDescription: 'We are looking for a collaborative professional. Strong communication is important.'
  });
  assert.equal(result.scoreBreakdown.jobTitle.score, null);
  assert.equal(result.scoreBreakdown.experience.score, null);
  assert.equal(result.scoreBreakdown.education.score, null);
  assert.equal(result.score, result.scoreBreakdown.keywords.score);
});

test('technical skills match with sentence punctuation but not as partial words', () => {
  const result = calculateAtsAnalysis({
    resumeText: 'React. Node.js, C++; C#. Next.js! ASP.NET, PostgreSQL; SQL.',
    jobDescription: 'Required: React, Node.js, C++, C#, Next.js, .NET, PostgreSQL, and SQL.'
  });
  assert.deepEqual(result.skills.matched, ['react', 'next.js', 'node.js', 'c++', 'c#', '.net', 'sql', 'postgresql']);

  const partialMatches = calculateAtsAnalysis({
    resumeText: 'ReactNative Node.jsx C++++ CSharp Next.jsx PostgreSQLish NoSQL.',
    jobDescription: 'React, Node.js, C++, C#, Next.js, PostgreSQL, SQL.'
  });
  assert.deepEqual(partialMatches.skills.matched, []);
});

test('resume text conversion omits design metadata and record IDs', () => {
  const text = resumeContentToText({
    personal: { fullName: 'Alex Lee' },
    experience: [{ id: 'hidden-id', role: 'Analyst' }],
    design: { font: 'Arial' },
    tailoredFor: 'Target Role',
    sourceAnalysisId: '123e4567-e89b-12d3-a456-426614174000'
  });
  assert.match(text, /Alex Lee/);
  assert.match(text, /Analyst/);
  assert.doesNotMatch(text, /hidden-id|Arial|Target Role|123e4567/);
});

test('slash-separated skills and canonical aliases match without false positives', () => {
  const result = calculateAtsAnalysis({
    resumeText: 'Software Engineer with 4+ years of software engineering experience. Built React.js frontends, NodeJS APIs, Postgres databases, and REST APIs using HTML and CSS.',
    jobDescription: 'Senior Engineer\nRequired: HTML/CSS, React, Node.js, PostgreSQL, REST API, Docker. 4 years of software engineering experience.'
  });
  assert.deepEqual(result.skills.matched, ['react', 'node.js', 'postgresql', 'html', 'css', 'rest api']);
  assert.deepEqual(result.skills.missing, ['docker']);
  assert.equal(result.keywords.missing.includes('html/css'), false);
  assert.equal(result.experience.candidateYears, 4);
  assert.equal(result.experience.requiredYears, 4);
});
