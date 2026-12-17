import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { generateAI, hasThirdPersonVoice } from '../src/ai.js';

const originalApiKey = process.env.OPENAI_API_KEY;
const originalFetch = globalThis.fetch;
let generatedText = 'Clear, evidence-based candidate statement.';
let lastRequest = null;
let fetchImpl = null;
process.env.OPENAI_API_KEY = 'test-key';
globalThis.fetch = async (url, init) => {
  lastRequest = JSON.parse(init.body);
  if (fetchImpl) return fetchImpl(url, init);
  const content = typeof generatedText === 'function' ? generatedText() : generatedText;
  return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content } }] }), { status: 200 });
};

after(() => {
  globalThis.fetch = originalFetch;
  if (originalApiKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = originalApiKey;
});

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

test('all Writing Studio actions call OpenAI and return suggestions', async () => {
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

test('OpenAI rate-limit and missing key errors map to appropriate HTTP statuses', async () => {
  try {
    fetchImpl = async () => new Response(JSON.stringify({ error: { message: 'Rate limit reached' } }), { status: 429 });
    const rateRes = response();
    await generateAI({ body: { action: 'grammar', text: 'Built a web application.' } }, rateRes);
    assert.equal(rateRes.statusCode, 429);

    delete process.env.OPENAI_API_KEY;
    const keyRes = response();
    await generateAI({ body: { action: 'grammar', text: 'Built a web application.' } }, keyRes);
    assert.equal(keyRes.statusCode, 503);
  } finally {
    process.env.OPENAI_API_KEY = 'test-key';
    fetchImpl = null;
  }
});

test('writing actions send the humanised system prompt', async () => {
  generatedText = 'Frontend developer who builds product UI with React.';
  const res = response();
  await generateAI({ body: { action: 'summary', text: 'Used React to build product UI.' } }, res);
  assert.equal(res.statusCode, 200);
  const system = lastRequest.messages.find(m => m.role === 'system');
  assert.ok(system, 'system message is sent');
  assert.match(system.content, /as if the candidate wrote it/);
  assert.match(system.content, /she, her/);
  assert.match(lastRequest.messages.at(-1).content, /3 to 4 sentences/);
});

test('third-person drafts are regenerated once, then rejected', async () => {
  const drafts = ['She is a frontend developer who uses React.', 'Frontend developer who builds product UI with React.'];
  generatedText = () => drafts.shift();
  const okRes = response();
  await generateAI({ body: { action: 'summary', text: 'Used React to build product UI.' } }, okRes);
  assert.equal(okRes.statusCode, 200);
  assert.equal(okRes.body.text, 'Frontend developer who builds product UI with React.');
  assert.match(lastRequest.messages.at(-1).content, /third person/);

  generatedText = 'He builds product UI with React.';
  const badRes = response();
  await generateAI({ body: { action: 'summary', text: 'Used React to build product UI.' } }, badRes);
  assert.equal(badRes.statusCode, 422);
});

test('third-person check ignores pronouns already in the source', () => {
  assert.equal(hasThirdPersonVoice('Mentored a junior on his first release', 'Mentored a junior on his first release'), false);
  assert.equal(hasThirdPersonVoice('Her work focused on React', 'Worked on React'), true);
  assert.equal(hasThirdPersonVoice('Shepherded the release', 'Worked on releases'), false);
});

test('another form of a source word is not treated as a new skill', async () => {
  generatedText = 'Experience testing employer and candidate flows and fixing bugs.';
  const res = response();
  await generateAI({ body: { action: 'enhance', text: 'Tested employer and candidate flows and fixed bugs.' } }, res);
  assert.equal(res.statusCode, 200);

  generatedText = 'Tested flows and deployed them with Docker.';
  const bad = response();
  await generateAI({ body: { action: 'enhance', text: 'Tested employer and candidate flows.' } }, bad);
  assert.equal(bad.statusCode, 422);
});
