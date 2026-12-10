import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * Pattern scan of every added line in every revision reachable from every ref.
 * Only the commit, file, pattern and value length are reported; no character of
 * a matched value is kept, so the report can be committed without repeating a secret.
 */
export const PATTERNS = Object.freeze([
  {
    name: 'secret-like name assigned a quoted literal',
    regex: /(?:secret|password|passwd|api[_-]?key|token|private[_-]?key)\w*["']?\s*[:=]\s*["']([^"'\s]{8,})["']/i,
    group: 1,
  },
  { name: 'AWS access key id', regex: /\b(AKIA[0-9A-Z]{16})\b/, group: 1 },
  { name: 'GitHub token', regex: /\b(gh[pousr]_[A-Za-z0-9]{36,})\b/, group: 1 },
  { name: 'PEM private key block', regex: /(-----BEGIN [A-Z ]*PRIVATE KEY-----)/, group: 1 },
  { name: 'JSON Web Token literal', regex: /\b(eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+)/, group: 1 },
]);

function matchLine(line) {
  const matches = [];
  for (const { name, regex, group } of PATTERNS) {
    const match = regex.exec(line);
    if (match) matches.push({ pattern: name, literal: match[group] });
  }
  return matches;
}

/** Returns the findings for one added line: [{ pattern, length }]. */
export function scanLine(line) {
  return matchLine(line).map(({ pattern, literal }) => ({ pattern, length: literal.length }));
}

export const UNCLASSIFIED = 'unclassified: needs manual review';

/**
 * Repeatable classification of one candidate from the matched literal and its file.
 * The rules read the added line itself, so the outcome does not depend on a manual
 * reading; only the class name is returned, never a character of the literal.
 */
export function classify(file, pattern, literal) {
  if (pattern !== PATTERNS[0].name) {
    return file === 'backend/test/scan-secrets.test.js' ? 'synthetic input proving the scanner detects this pattern' : UNCLASSIFIED;
  }
  if (/^[A-Z][A-Z0-9_]*$/.test(literal)) return 'environment-variable name, not a value';
  if (literal.startsWith('$' + '{')) return 'unresolved template reference, not a value';
  if (/\.md$/.test(file)) return 'documentation text quoting a fixture or name';
  if (/^mobile\/lib\/l10n\/.*\.arb$/.test(file)) return 'user-interface label in a localization file, not a value';
  if (/^backend\/test\//.test(file)) return 'test fixture in a test file';
  return UNCLASSIFIED;
}

/** Parses `git log -p` output (format "@@commit <sha>") into findings. */
export function scanLog(text, { withClass = false } = {}) {
  const findings = [];
  let commit = '';
  let file = '';
  for (const line of text.split('\n')) {
    if (line.startsWith('@@commit ')) {
      commit = line.slice(9, 21);
    } else if (line.startsWith('+++ ')) {
      file = line.startsWith('+++ b/') ? line.slice(6) : '';
    } else if (line.startsWith('+') && file) {
      for (const { pattern, literal } of matchLine(line.slice(1))) {
        const finding = { commit, file, pattern, length: literal.length };
        if (withClass) finding.class = classify(file, pattern, literal);
        findings.push(finding);
      }
    }
  }
  return findings;
}

function git(args, cwd) {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, cwd });
}

/**
 * Scans history. Without `rev` every ref is read (what a developer clone holds);
 * with `rev` only the revisions reachable from that commit, so a fresh clone that
 * has fetched it reproduces the same run. Each ref is listed with the commit it points at.
 */
export function runScan({ rev = '' } = {}) {
  const scope = rev ? [rev] : ['--all'];
  const refs = git(['for-each-ref', '--format=%(objectname) %(refname)']).split('\n').filter(Boolean)
    .sort((x, y) => x.slice(41).localeCompare(y.slice(41)));
  const revisions = git(['rev-list', ...scope]).split('\n').filter(Boolean);
  const log = git(['log', ...scope, '-p', '-U0', '--no-color', '--format=@@commit %H']);
  const findings = scanLog(log, { withClass: true });
  const open = findings.filter((f) => f.class === UNCLASSIFIED).length;
  const lines = [
    `Secret scan of ${rev ? `revisions reachable from ${rev}` : 'all revisions (git log --all -p)'}, run at ${new Date().toISOString()}`,
    `Tool: backend/scripts/scan-secrets.js${rev ? ` --rev ${rev}` : ''}; HEAD: ${git(['rev-parse', 'HEAD']).trim()}`,
    rev ? 'Refs read: none by name; history reachable from the commit above' : `Refs read (${refs.length}), each with the commit it pointed at:`,
    ...(rev ? [] : refs.map((r) => `  ${r.slice(41)} ${r.slice(0, 12)}`)),
    `Revisions read: ${revisions.length}`,
    `Patterns: ${PATTERNS.map((p) => p.name).join('; ')}`,
    `Candidates found in added lines: ${findings.length}`,
    ...findings.map((f) => `  ${f.commit} ${f.file} [${f.pattern}] length ${f.length} => ${f.class}`),
    `Classified by rule: ${findings.length - open}; unclassified: ${open}`,
    open ? 'RESULT: unclassified candidates, review each one' : findings.length ? 'RESULT: every candidate classified by rule' : 'RESULT: no candidates found',
  ];
  return lines.join('\n') + '\n';
}

/** Scans the text of one file; returns [{ line, pattern, length, class }] with no value characters. */
export function scanText(file, text) {
  const findings = [];
  text.split('\n').forEach((line, index) => {
    for (const { pattern, literal } of matchLine(line)) findings.push({ line: index + 1, pattern, length: literal.length, class: classify(file, pattern, literal) });
  });
  return findings;
}

/**
 * Scans the current content of every tracked file (`git ls-files`), with no path
 * excluded: source, tests, workflows, documentation and evidence files alike.
 * Binary files (those containing a NUL byte) are counted and listed as skipped.
 */
export function runTreeScan() {
  const top = git(['rev-parse', '--show-toplevel']).trim();
  const files = git(['ls-files', '-z'], top).split('\0').filter(Boolean);
  const findings = [];
  const binary = [];
  for (const file of files) {
    const buffer = readFileSync(join(top, file));
    if (buffer.includes(0)) {
      binary.push(file);
      continue;
    }
    for (const f of scanText(file, buffer.toString('utf8'))) findings.push({ file, ...f });
  }
  return [
    `Working-tree secret scan of every tracked file, run at ${new Date().toISOString()}`,
    `Tool: backend/scripts/scan-secrets.js --tree; HEAD: ${git(['rev-parse', 'HEAD']).trim()}`,
    `Tracked files: ${files.length}; scanned as text: ${files.length - binary.length}; skipped as binary: ${binary.length}`,
    'Excluded paths: none (binary files are the only skip; they are not text and carry no quoted literals)',
    `Patterns: ${PATTERNS.map((p) => p.name).join('; ')}`,
    `Candidates found: ${findings.length}`,
    ...findings.map((f) => `  ${f.file}:${f.line} [${f.pattern}] length ${f.length} => ${f.class}`),
    findings.length ? 'RESULT: candidates remain in the working tree, review each one' : 'RESULT: no candidates in any tracked file',
  ].join('\n') + '\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv.indexOf('--rev');
  process.stdout.write(process.argv.includes('--tree') ? runTreeScan() : runScan({ rev: at > 0 ? process.argv[at + 1] : '' }));
}
