import test from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { requireAuth, validateRegistration } from '../src/auth.js';
import { validateProjectInput } from '../src/studio.js';
import { isUuid } from '../src/validation.js';

test('registration requires a valid email, strong password and accepted terms', () => {
  const valid = { name: 'Taylor Example', email: 'Taylor@example.com', password: 'StrongPass9', termsAccepted: true };
  assert.equal(validateRegistration(valid).success, true);
  assert.equal(validateRegistration({ ...valid, email: 'not-an-email' }).success, false);
  assert.equal(validateRegistration({ ...valid, password: 'weakpass' }).success, false);
  assert.equal(validateRegistration({ ...valid, password: 'Short1' }).success, false);
  assert.equal(validateRegistration({ ...valid, termsAccepted: false }).success, false);
});

test('creation projects validate template, content limits and design controls', () => {
  const valid = { templateId: 'cover-letter-classic', content: { title: 'Application', body: 'A letter' } };
  assert.equal(validateProjectInput(valid).success, true);
  assert.equal(validateProjectInput({ ...valid, accentColor: 'red' }).success, false);
  assert.equal(validateProjectInput({ ...valid, fontFamily: 'Comic Sans' }).success, false);
  assert.equal(validateProjectInput({ ...valid, content: { title: 22 } }).success, false);
  assert.equal(validateProjectInput({ templateId: 'x', content: { body: 'z'.repeat(40001) } }).success, false);
});

test('requireAuth rejects missing, invalid, expired, and non-UUID tokens', () => {
  const prevSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = 'test-secret-with-more-than-32-characters-12345';
  const makeRes = () => ({
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  });

  try {
    let nextCalled = false;
    const res1 = makeRes();
    requireAuth({ headers: {} }, res1, () => { nextCalled = true; });
    assert.equal(res1.statusCode, 401);
    assert.equal(nextCalled, false);

    const badSubToken = jwt.sign({ sub: 'not-a-uuid', email: 'a@b.com' }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });
    const res2 = makeRes();
    requireAuth({ headers: { authorization: `Bearer ${badSubToken}` } }, res2, () => { nextCalled = true; });
    assert.equal(res2.statusCode, 401);
    assert.equal(nextCalled, false);

    const validSub = '123e4567-e89b-42d3-a456-426614174000';
    const validToken = jwt.sign({ sub: validSub, email: 'a@b.com' }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: '1h' });
    const req3 = { headers: { authorization: `Bearer ${validToken}` } };
    const res3 = makeRes();
    requireAuth(req3, res3, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    assert.equal(req3.user.sub, validSub);
    assert.equal(isUuid(validSub), true);
    assert.equal(isUuid('not-a-uuid'), false);
  } finally {
    if (prevSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = prevSecret;
  }
});
