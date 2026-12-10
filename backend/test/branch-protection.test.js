import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateProtection, formatRows, REQUIRED_CHECKS } from '../scripts/verify-branch-protection.js';

const good = () => ({
  required_status_checks: { contexts: [...REQUIRED_CHECKS] },
  required_pull_request_reviews: {
    required_approving_review_count: 1,
    require_last_push_approval: true,
    dismiss_stale_reviews: true,
  },
  allow_force_pushes: { enabled: false },
  allow_deletions: { enabled: false },
});

const failing = (protection) => evaluateProtection(protection).filter((r) => !r.ok).map((r) => r.rule);

test('compliant protection passes every rule', () => {
  assert.deepEqual(failing(good()), []);
});

test('minimum approvers must be at least 1', () => {
  const p = good();
  p.required_pull_request_reviews.required_approving_review_count = 0;
  assert.deepEqual(failing(p), ['Minimum approvers']);
  p.required_pull_request_reviews.required_approving_review_count = 2;
  assert.deepEqual(failing(p), []);
  delete p.required_pull_request_reviews;
  assert.ok(failing(p).includes('Minimum approvers'));
});

test('creator votes must not be counted', () => {
  const p = good();
  p.required_pull_request_reviews.require_last_push_approval = false;
  assert.deepEqual(failing(p), ['Creator votes not counted']);
  delete p.required_pull_request_reviews.require_last_push_approval;
  assert.deepEqual(failing(p), ['Creator votes not counted']);
});

test('votes must be reset on new pushes', () => {
  const p = good();
  p.required_pull_request_reviews.dismiss_stale_reviews = false;
  assert.deepEqual(failing(p), ['Votes reset on new pushes']);
  delete p.required_pull_request_reviews.dismiss_stale_reviews;
  assert.deepEqual(failing(p), ['Votes reset on new pushes']);
});

test('a missing CI check is reported by name', () => {
  const p = good();
  p.required_status_checks.contexts = REQUIRED_CHECKS.filter((c) => c !== 'Backend tests');
  assert.deepEqual(failing(p), ['Status check "Backend tests" required']);
});

test('missing checks, force pushes and deletion are reported', () => {
  const p = good();
  p.required_status_checks.contexts = ['Backend lint'];
  p.allow_force_pushes.enabled = true;
  p.allow_deletions.enabled = true;
  assert.equal(failing(p).length, 6);
});

test('rows record the configured value and the result', () => {
  const lines = formatRows('main', evaluateProtection(good()));
  assert.ok(lines.includes('| main | Minimum approvers | 1 | >= 1 | pass |'));
  assert.ok(lines.includes('| main | Creator votes not counted | true | true | pass |'));
  assert.ok(formatRows('main', evaluateProtection({})).every((l) => l.endsWith('| FAIL |')));
});
