import test from 'node:test';
import assert from 'node:assert/strict';
import { validateResumeContent } from '../src/resume-validation.js';

function validContent(overrides = {}) {
  return {
    personal: {
      fullName: 'Taylor Example',
      headline: 'Product Designer',
      email: 'taylor@example.com',
      phone: '+1 202 555 0123',
      country: 'US',
      city: 'Washington',
      linkedin: 'https://linkedin.com/in/example',
      github: '',
      website: 'https://example.com'
    },
    experience: [],
    education: [],
    projects: [],
    skills: ['Product design'],
    certifications: [],
    ...overrides
  };
}

test('resume validation blocks missing and malformed required personal details', () => {
  const errors = validateResumeContent(validContent({
    personal: { fullName: '', headline: '', email: 'bad-email', phone: '123', country: 'US', city: '' }
  }));
  const paths = errors.map(item => item.path);
  assert.ok(paths.includes('personal.fullName'));
  assert.ok(paths.includes('personal.headline'));
  assert.ok(paths.includes('personal.email'));
  assert.ok(paths.includes('personal.phone'));
  assert.ok(paths.includes('personal.city'));
  assert.ok(paths.includes('personal.links'));
});

test('resume validation accepts GitHub or portfolio, including both', () => {
  const cases = [
    { github: 'https://github.com/taylor', website: '' },
    { github: '', website: 'https://example.com' },
    { github: 'https://github.com/taylor', website: 'https://example.com' }
  ];
  for (const links of cases) {
    const errors = validateResumeContent(validContent({ personal: { ...validContent().personal, ...links } }));
    assert.equal(errors.some(item => item.path === 'personal.links'), false);
    assert.equal(errors.some(item => item.path === 'personal.github' || item.path === 'personal.website'), false);
  }
});

test('resume validation rejects malformed URLs and incomplete experience, education and projects', () => {
  const content = validContent({
    personal: { ...validContent().personal, linkedin: 'javascript:alert(1)', github: '', website: 'portfolio.example' },
    experience: [{ id: 'exp-1', role: '', company: '', startDate: '2024-13', current: false, endDate: '', bullets: [''] }],
    education: [{ id: 'edu-1', degree: '', school: '', startDate: '', endDate: '' }],
    projects: [{ id: 'proj-1', name: '', description: '', link: 'not-a-url' }]
  });
  const errors = validateResumeContent(content);
  const paths = errors.map(item => item.path);
  assert.ok(paths.includes('personal.linkedin'));
  assert.ok(paths.includes('personal.website'));
  assert.ok(paths.includes('experience.exp-1.role'));
  assert.ok(paths.includes('experience.exp-1.startDate'));
  assert.ok(paths.includes('education.edu-1.degree'));
  assert.ok(paths.includes('projects.proj-1.description'));
  assert.ok(paths.includes('projects.proj-1.link'));
});

test('resume validation rejects empty and duplicate skills and an invalid phone for country', () => {
  const errors = validateResumeContent(validContent({
    personal: { ...validContent().personal, phone: '123' },
    skills: ['React', 'react', '']
  }));
  assert.ok(errors.some(item => item.path === 'personal.phone'));
  assert.ok(errors.some(item => item.path === 'skills'));
});

test('resume validation requires a LinkedIn profile URL', () => {
  const missing = validateResumeContent({ ...validContent(), personal: { ...validContent().personal, linkedin: '  ' } });
  assert.deepEqual(missing.filter(item => item.path === 'personal.linkedin').map(item => item.message), ['Enter your LinkedIn profile URL.']);
  assert.equal(validateResumeContent(validContent()).length, 0);
});
