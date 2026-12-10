import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateBranchName, validatePullRequestFlow } from '../scripts/check-branch-name.js';

test('accepts main, development and feature branches', () => {
  for (const name of ['main', 'development', 'feature/2194-farmerapp-1-project-setup-ci', 'feature/7-x']) {
    assert.equal(validateBranchName(name), null, name);
  }
});

test('rejects names outside the convention', () => {
  for (const name of [
    '', '  ', undefined, 'master', 'feature/', 'feature/login', 'feature/12-', 'feature/12-Bad-Name',
    'feature/12-a--b', 'feature/12-a_b', 'hotfix/12-a', 'feature/12-a/b', 'Feature/12-a',
  ]) {
    assert.notEqual(validateBranchName(name), null, String(name));
  }
});

test('pull requests follow feature -> development -> main', () => {
  assert.equal(validatePullRequestFlow('feature/1-a', 'development'), null);
  assert.equal(validatePullRequestFlow('development', 'main'), null);
  assert.notEqual(validatePullRequestFlow('feature/1-a', 'main'), null);
  assert.notEqual(validatePullRequestFlow('main', 'development'), null);
  assert.notEqual(validatePullRequestFlow('bad-name', 'development'), null);
  assert.notEqual(validatePullRequestFlow('feature/1-a', 'feature/2-b'), null);
});
