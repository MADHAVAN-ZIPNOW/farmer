import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { classify, runTreeScan, scanLine, scanLog, scanText, UNCLASSIFIED } from '../scripts/scan-secrets.js';

const QUOTE = '"';
const assign = (name, value) => `const ${name} = ${QUOTE}${value}${QUOTE};`;

test('scanLine flags a secret-like name assigned a quoted literal', () => {
  const [finding] = scanLine(assign('jwtSecret', '0123456789'.concat('abcdef')));
  assert.equal(finding.pattern, 'secret-like name assigned a quoted literal');
  assert.equal(finding.length, 16);
  assert.deepEqual(Object.keys(finding).sort(), ['length', 'pattern']);
});

test('scanLine flags AWS ids, GitHub tokens, PEM headers and JWTs', () => {
  assert.equal(scanLine(`id ${'AKIA'}${'ABCDEFGHIJKLMNOP'}`)[0].pattern, 'AWS access key id');
  assert.equal(scanLine(`x ghp_${'a'.repeat(36)}`)[0].pattern, 'GitHub token');
  assert.equal(scanLine(`${'-'.repeat(5)}BEGIN RSA PRIVATE KEY${'-'.repeat(5)}`)[0].pattern, 'PEM private key block');
  assert.equal(scanLine(['eyJhbGciOiJIUzI1', 'eyJzdWIiOiIxMjM0', 'c2lnbmF0dXJl'].join('.'))[0].pattern, 'JSON Web Token literal');
});

test('scanLine ignores ordinary code and environment reads', () => {
  assert.deepEqual(scanLine('const secret = process.env.JWT_SECRET;'), []);
  assert.deepEqual(scanLine('password = ""'), []);
});

test('scanLog reports only added lines, with commit and file', () => {
  const log = [
    '@@commit 0123456789abcdef',
    '--- a/x.js',
    '+++ b/x.js',
    `-${assign('apiKey', 'removed-' + 'value-1')}`,
    `+${assign('apiKey', 'added-' + 'value-12')}`,
    '@@commit fedcba9876543210',
    '+++ /dev/null',
    `+${assign('apiKey', 'deleted-' + 'file-1')}`,
  ].join('\n');
  assert.deepEqual(scanLog(log), [
    { commit: '0123456789ab', file: 'x.js', pattern: 'secret-like name assigned a quoted literal', length: 14 },
  ]);
});

test('every candidate in the evidence file has exactly one disposition row', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const evidence = read('../../docs/secret-scan-evidence.txt');
  const dispositions = read('../../docs/secret-scan-dispositions.md');
  const candidates = [...evidence.matchAll(/^ {2}([0-9a-f]{12}) (\S+) \[[^\]]+\] length (\d+)(?: => .+)?$/gm)];
  const rows = [...dispositions.matchAll(/^\| \d+ \| `([0-9a-f]{12})` \| `([^`]+)` \| (\d+) \|/gm)];
  const key = (commit, file, length) => `${commit} ${file} ${length}`;
  const wanted = candidates.map((m) => key(m[1], m[2], m[3])).sort();
  const documented = rows.map((m) => key(m[1], m[2], m[3])).sort();
  assert.match(evidence, new RegExp(`Candidates found in added lines: ${candidates.length}\\b`));
  assert.deepEqual(documented, wanted);
});

test('scan output never contains the matched value', () => {
  const [finding] = scanLine(assign('token', 'supersecret' + 'value'));
  assert.doesNotMatch(JSON.stringify(finding), new RegExp('supersecret' + 'value'));
});

const NAME = 'secret-like name assigned a quoted literal';

test('classify labels each kind of candidate without returning the value', () => {
  assert.match(classify('backend/src/config.js', NAME, 'JWT_ACCESS_SECRET'), /^environment-variable name/);
  assert.match(classify('README.md', NAME, 'some-phrase'), /^documentation text/);
  assert.match(classify('backend/test/x.test.js', NAME, 'some-phrase'), /^test fixture/);
  assert.match(classify('backend/test/x.test.js', NAME, '$' + '{process.env.X}'), /^unresolved template/);
});

test('classify leaves source files and non-name patterns for manual review', () => {
  assert.equal(classify('backend/src/app.js', NAME, 'hunter2hunter2'), UNCLASSIFIED);
  assert.equal(classify('backend/test/x.test.js', 'AWS access key id', 'AKIA' + 'ABCDEFGHIJKLMNOP'), UNCLASSIFIED);
});

test('scanLog adds the class only when asked, and never the value', () => {
  const log = '@@commit 0123456789abcdef\n+++ b/backend/src/c.js\n+const a = { jwtAccessSecret: ' + '"JWT_ACCESS_' + 'SECRET" };\n+' + assign('apiKey', 'plain-' + 'value-1');
  assert.equal(scanLog(log)[0].class, undefined);
  const [env, plain] = scanLog(log, { withClass: true });
  assert.match(env.class, /^environment-variable name/);
  assert.equal(plain.class, UNCLASSIFIED);
  assert.doesNotMatch(JSON.stringify([env, plain]), new RegExp('plain-' + 'value-1'));
});

test('scanText reports line numbers and classes for a tracked file, never the value', () => {
  const text = ['# notes', assign('apiKey', 'plain-' + 'value-1'), 'const ok = 1;'].join('\n');
  const findings = scanText('docs/notes.md', text);
  assert.deepEqual(findings.map((f) => f.line), [2]);
  assert.match(findings[0].class, /^documentation text/);
  assert.doesNotMatch(JSON.stringify(findings), new RegExp('plain-' + 'value-1'));
  assert.equal(scanText('backend/src/c.js', text)[0].class, UNCLASSIFIED);
});

test('the tree scan reads every tracked file, docs included, and excludes no path', () => {
  const report = runTreeScan();
  const tracked = execFileSync('git', ['ls-files', '-z', ':/'], { encoding: 'utf8' }).split('\0').filter(Boolean).length;
  assert.match(report, new RegExp(`Tracked files: ${tracked};`));
  assert.match(report, /Excluded paths: none/);
  assert.doesNotMatch(report, /unclassified/);
});
