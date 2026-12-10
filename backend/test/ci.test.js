import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8').replaceAll('\r\n', '\n');

/** Returns the text of one top-level job, from its key to the next job key. */
function job(name) {
  const start = workflow.indexOf(`\n  ${name}:\n`);
  assert.notEqual(start, -1, `job "${name}" is missing from ci.yml`);
  const rest = workflow.slice(start + 1);
  const next = rest.slice(1).search(/^ {2}[\w-]+:\n/m);
  return next === -1 ? rest : rest.slice(0, next + 1);
}

test('CI runs on every pull request, not only selected branches', () => {
  assert.match(workflow, /^ {2}pull_request:\s*$/m);
  assert.doesNotMatch(workflow, /pull_request:\n\s+branches/);
});

test('backend lint and test jobs install from the lockfile and run the npm scripts', () => {
  for (const [name, script] of [
    ['lint', 'npm run lint'],
    ['test', 'npm run coverage | tee coverage-report.txt'],
  ]) {
    const body = job(name);
    assert.match(body, /npm ci/);
    assert.ok(body.includes(`run: ${script}`), `${name} job must run "${script}"`);
  }
});

test('Flutter jobs run analyze and test', () => {
  assert.match(job('flutter-lint'), /flutter analyze --fatal-infos/);
  assert.match(job('flutter-test'), /flutter test/);
});

test('workflow token is read-only', () => {
  assert.match(workflow, /^permissions:\n {2}contents: read$/m);
});

test('coverage gate measures src and enforces 60% thresholds', () => {
  const script = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts['test:coverage'];
  assert.match(script, /--test-coverage-include=src\/\*\*\/\*\.js/);
  for (const metric of ['lines', 'functions', 'branches']) {
    assert.match(script, new RegExp(`--test-coverage-${metric}=60(\\s|$)`));
  }
  assert.match(job('test'), /node-version: 22/);
});

test('a failing test run fails the job even though its output is piped through tee', () => {
  const body = job('test');
  const step = body.slice(body.indexOf('Run tests with coverage gate'), body.indexOf('Report coverage'));
  assert.match(step, /^ {8}shell: bash\b/m);
});

test('CI reports measured coverage in the job summary and as an artifact', () => {
  const body = job('test');
  assert.match(body, /GITHUB_STEP_SUMMARY/);
  assert.match(body, /actions\/upload-artifact@v4/);
  assert.match(body, /path: backend\/coverage-report\.txt/);
});
