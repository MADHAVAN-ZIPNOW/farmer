import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' });

test('installed dependency directories are not tracked by git', (t) => {
  let tracked;
  try {
    tracked = git('ls-files', '--', '*node_modules/*');
  } catch {
    t.skip('not running inside a git checkout');
    return;
  }
  assert.equal(tracked.trim(), '');
});

test('package-lock.json is committed to git and not ignored', (t) => {
  let tracked;
  try {
    tracked = git('ls-files', '--', 'package-lock.json');
  } catch {
    t.skip('not running inside a git checkout');
    return;
  }
  assert.equal(tracked.trim(), 'package-lock.json');
});

test('package-lock.json lists the same dependencies as package.json so npm ci succeeds', () => {
  const read = (name) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'));
  const pkg = read('package.json');
  const root = read('package-lock.json').packages[''];
  assert.equal(root.name, pkg.name);
  assert.deepEqual(root.dependencies, pkg.dependencies);
  assert.deepEqual(root.devDependencies, pkg.devDependencies);
});

test('generated and local IDE/build files are not tracked by git', (t) => {
  let tracked;
  try {
    tracked = git('ls-files');
  } catch {
    t.skip('not running inside a git checkout');
    return;
  }
  const generated = /(^|\/)(\.dart_tool|\.idea|\.gradle|build|node_modules)\/|(^|\/)local\.properties$|\.iml$/;
  assert.deepEqual(tracked.split('\n').filter((f) => generated.test(f)), []);
});

test('root .gitignore excludes Flutter and IDE generated output', () => {
  const ignore = readFileSync(new URL('../../.gitignore', import.meta.url), 'utf8');
  for (const pattern of ['**/.dart_tool/', '**/build/', '**/.gradle/', '**/.idea/']) {
    assert.ok(ignore.split(/\r?\n/).includes(pattern), `missing ${pattern}`);
  }
});

test('node_modules is ignored and the lockfile stays present', () => {
  const ignore = readFileSync(new URL('../.gitignore', import.meta.url), 'utf8');
  assert.match(ignore, /^node_modules\/?$/m);
  const lock = readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8');
  assert.ok(JSON.parse(lock).lockfileVersion);
});
