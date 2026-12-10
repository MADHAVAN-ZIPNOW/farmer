import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { requireUser, signToken as signAccess } from '../src/auth.js';
import { signToken, verifyToken, TokenError } from '../src/tokens.js';

const secret = 's'.repeat(32);
const enc = (v) => Buffer.from(v).toString('base64url');
const header = enc(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
const sig = (p) => createHmac('sha256', secret).update(`${header}.${p}`).digest('base64url');
// Builds a correctly signed token around an arbitrary payload string.
const signedWith = (payload) => `${header}.${enc(payload)}.${sig(enc(payload))}`;

// Runs the auth middleware and returns the error it passed on, or undefined when the token was accepted.
const run = (token, key = secret) => {
  let result;
  const req = { get: () => (token === undefined ? undefined : `Bearer ${token}`) };
  requireUser(key)(req, {}, (e) => { result = e; });
  return result;
};

test('access token expires after its ttl', () => {
  const past = signAccess('user-1', secret, 60, () => Date.now() - 120_000);
  assert.ok(run(past) instanceof Error);
  assert.equal(run(signAccess('user-1', secret, 60)), undefined);
});

test('access token with unparseable or incomplete claims is rejected', () => {
  assert.ok(run(signedWith('not json')) instanceof Error);
  assert.ok(run(signedWith(JSON.stringify({ sub: '', exp: 9_999_999_999 }))) instanceof Error);
  assert.ok(run(signedWith(JSON.stringify({ sub: 'u', exp: 'soon' }))) instanceof Error);
});

test('access token is rejected without secret, header or when signed with another key', () => {
  assert.ok(run(signAccess('u', secret), '') instanceof Error);
  assert.ok(run(signAccess('u', 'x'.repeat(32))) instanceof Error);
  assert.ok(run(undefined) instanceof Error);
});

test('verifyToken rejects non-JSON, non-object and subject-less claims as malformed', () => {
  for (const body of ['nope', 'null', JSON.stringify({ typ: 'access' })]) {
    const p = enc(body);
    assert.throws(() => verifyToken(`${header}.${p}.${sig(p)}`, secret, 'access'), TokenError);
  }
});

test('verifyToken enforces type and expiry', () => {
  const token = signToken({ sub: 'u', typ: 'access', exp: 1000 }, secret);
  assert.throws(() => verifyToken(token, secret, 'refresh', 500), TokenError);
  assert.throws(() => verifyToken(token, secret, 'access', 1000), TokenError);
  assert.equal(verifyToken(token, secret, 'access', 999).sub, 'u');
});
