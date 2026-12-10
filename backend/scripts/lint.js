import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SOURCE_DIRS = ['src', 'scripts', 'test'];

// Line rules for backend source. CLI tools in scripts/ may print, so no-console skips them.
export const LINE_RULES = Object.freeze([
  { name: 'no-debugger', pattern: /^\s*debugger\b/ },
  { name: 'no-console', pattern: /\bconsole\.(log|debug|info|warn|error|trace)\s*\(/, skipDirs: ['scripts'] },
  { name: 'no-focused-tests', pattern: /\b(?:test|describe|it)\.only\s*\(/ },
  { name: 'no-trailing-whitespace', pattern: /[ \t]+$/ },
]);

/** Returns a list of "file:line rule" problems found in `source`. */
export function lintSource(file, source, dir) {
  const problems = [];
  source.split(/\r?\n/).forEach((line, index) => {
    for (const rule of LINE_RULES) {
      if (rule.skipDirs?.includes(dir)) continue;
      if (rule.pattern.test(line)) problems.push(`${file}:${index + 1} ${rule.name}`);
    }
  });
  return problems;
}

function listJsFiles(dir) {
  try {
    return readdirSync(join(ROOT, dir)).filter((f) => f.endsWith('.js')).map((f) => join(dir, f));
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function run() {
  const problems = [];
  for (const dir of SOURCE_DIRS) {
    for (const file of listJsFiles(dir)) {
      const syntax = spawnSync(process.execPath, ['--check', join(ROOT, file)], { encoding: 'utf8' });
      if (syntax.status !== 0) problems.push(`${file} syntax error:\n${syntax.stderr.trim()}`);
      problems.push(...lintSource(file, readFileSync(join(ROOT, file), 'utf8'), dir));
    }
  }
  if (problems.length > 0) {
    console.error(`Lint failed:\n${problems.join('\n')}`);
    process.exit(1);
  }
  console.log('Lint passed.');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) run();
