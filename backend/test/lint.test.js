import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lintSource } from '../scripts/lint.js';

test('accepts clean source', () => {
  assert.deepEqual(lintSource('src/a.js', 'export const a = 1;\n', 'src'), []);
});

test('flags console calls in src but not in scripts', () => {
  const call = ['console', 'log(1);'].join('.');
  assert.deepEqual(lintSource('src/a.js', call, 'src'), ['src/a.js:1 no-console']);
  assert.deepEqual(lintSource('scripts/a.js', call, 'scripts'), []);
});

test('flags debugger, focused tests and trailing whitespace with line numbers', () => {
  const source = 'const a = 1;\ndebugger;\ntest.only("x", () => {});\nconst b = 2; \n';
  assert.deepEqual(lintSource('test/a.js', source, 'test'), [
    'test/a.js:2 no-debugger',
    'test/a.js:3 no-focused-tests',
    'test/a.js:4 no-trailing-whitespace',
  ]);
});

test('eslint config fails on console and direct process stream output in src', async () => {
  const { ESLint } = await import('eslint');
  const eslint = new ESLint({ cwd: process.cwd() });
  const lint = async (code, filePath) => {
    const [result] = await eslint.lintText(code, { filePath });
    return result.messages.filter((m) => m.severity === 2).map((m) => m.ruleId);
  };
  assert.ok((await lint(['console', 'log(1);\n'].join('.'), 'src/x.js')).includes('no-console'));
  assert.ok((await lint('process.stderr.write("a");\n', 'src/x.js')).includes('no-restricted-syntax'));
  assert.deepEqual(await lint('process.stdout.write("a");\n', 'src/logger.js'), []);
});
