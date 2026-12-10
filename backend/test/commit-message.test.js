import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateCommitMessage } from '../scripts/check-commit-message.js';

test('accepts <type>(<scope>): <summary> with an allowed type', () => {
  for (const msg of [
    'feat(auth): add refresh token rotation',
    'fix(ci): pin node version\n\nLonger body text.',
    'test(config): cover missing env vars',
    'docs(contributing): describe commit format',
    'refactor(mobile/api): split client into modules',
  ]) {
    assert.equal(validateCommitMessage(msg), null, msg);
  }
});

test('rejects generic, untyped, unscoped or unknown-type messages', () => {
  for (const msg of [
    '', '  ', undefined, 'Initial commit',
    'Claude (DTEK Automation): #2341 Fix scanner disposition',
    'feat: no scope', 'feature(auth): wrong type', 'chore(ci): not allowed',
    'feat(Auth): uppercase scope', 'feat(auth):missing space', 'feat(auth): ', 'fix(ci): wip',
    'fix(ci): Address review comments', 'fix(ci): final', 'fix(ci): update config',
  ]) {
    assert.notEqual(validateCommitMessage(msg), null, String(msg));
  }
});
