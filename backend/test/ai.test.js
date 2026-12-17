import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { generateAI } from '../src/ai.js';

const originalApiKey = process.env.GEMINI_API_KEY;
const originalGetModel = GoogleGenerativeAI.prototype.getGenerativeModel;
let generatedText = 'Clear, evidence-based candidate statement.';
process.env.GEMINI_API_KEY = 'test-key';
GoogleGenerativeAI.prototype.getGenerativeModel = function () {
  return { generateContent: async () => ({ response: { text: () => generatedText } }) };
};

after(() => {
  GoogleGenerativeAI.prototype.getGenerativeModel = originalGetModel;
  if (originalApiKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalApiKey;
});

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

test('all Writing Studio actions call Gemini and return suggestions', async () => {
  const actions = ['summary', 'bullets', 'enhance', 'grammar', 'tone', 'actionVerbs', 'project', 'coverLetter', 'tailor', 'skills', 'improve'];
  for (const action of actions) {
    generatedText = action === 'skills'
      ? JSON.stringify({ skills: [{ skill: 'React', evidence: 'Used React to build product UI' }] })
      : 'Clear, evidence-based candidate statement.';
    const res = response();
    await generateAI({
      body: {
        action,
        text: 'Used React to build product UI.',
        experience: 'Used React to build product UI.',
        role: 'Frontend Developer',
        jobDescription: ['coverLetter', 'tailor'].includes(action) ? 'Frontend role requiring React and product development.' : undefined
      }
    }, res);
    assert.equal(res.statusCode, 200, `${action} should succeed`);
    assert.equal(typeof res.body.text, 'string', `${action} should return editable text`);
  }
});

test('duplicate generated lines are removed', async () => {
  generatedText = 'Improved a workflow.\nImproved a workflow.';
  const res = response();
  await generateAI({ body: { action: 'grammar', text: 'Improved a workflow.' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.text, 'Improved a workflow.');
});

test('unsupported numbers are rejected', async () => {
  generatedText = 'Improved results by 40%.';
  const res = response();
  await generateAI({ body: { action: 'enhance', text: 'Improved the reporting process.' } }, res);
  assert.equal(res.statusCode, 422);
  assert.match(res.body.message, /number not found/i);
});

test('skills without exact candidate evidence are not suggested', async () => {
  generatedText = JSON.stringify({ skills: [{ skill: 'Kubernetes', evidence: 'Managed Kubernetes deployments' }] });
  const res = response();
  await generateAI({ body: { action: 'skills', text: 'Used React to build product UI.' } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.skills, []);
  assert.match(res.body.text, /No additional skills/i);
});

test('job-specific generation requires a job description', async () => {
  const res = response();
  await generateAI({ body: { action: 'coverLetter', text: 'Used React to build product UI.' } }, res);
  assert.equal(res.statusCode, 400);
});

test('skills match properly when followed by sentence punctuation', async () => {
  generatedText = JSON.stringify({ skills: [{ skill: 'React', evidence: 'Built UI with React.' }] });
  const res = response();
  await generateAI({ body: { action: 'skills', text: 'Built UI with React.' } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.skills, [{ skill: 'React', evidence: 'Built UI with React.' }]);
});

test('unsupported percentage is rejected even when bare number exists in source', async () => {
  generatedText = 'Improved delivery speed by 40%.';
  const res = response();
  await generateAI({ body: { action: 'enhance', text: 'Completed 40 tasks on schedule.' } }, res);
  assert.equal(res.statusCode, 422);
  assert.match(res.body.message, /number not found/i);
});

test('unsupported expanded skills such as CI/CD are rejected', async () => {
  generatedText = 'Configured CI/CD pipelines for the team.';
  const res = response();
  await generateAI({ body: { action: 'enhance', text: 'Configured application deployments for the team.' } }, res);
  assert.equal(res.statusCode, 422);
  assert.match(res.body.message, /skill not found/i);
});

test('Gemini rate-limit and missing key errors map to appropriate HTTP statuses', async () => {
  const prevGetModel = GoogleGenerativeAI.prototype.getGenerativeModel;
  try {
    GoogleGenerativeAI.prototype.getGenerativeModel = function () {
      return {
        generateContent: async () => {
          throw Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 });
        }
      };
    };
    const rateRes = response();
    await generateAI({ body: { action: 'grammar', text: 'Built a web application.' } }, rateRes);
    assert.equal(rateRes.statusCode, 429);

    delete process.env.GEMINI_API_KEY;
    const keyRes = response();
    await generateAI({ body: { action: 'grammar', text: 'Built a web application.' } }, keyRes);
    assert.equal(keyRes.statusCode, 503);
  } finally {
    process.env.GEMINI_API_KEY = 'test-key';
    GoogleGenerativeAI.prototype.getGenerativeModel = prevGetModel;
  }
});
