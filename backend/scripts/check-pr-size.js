import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const MAX_CHANGED_LINES = 400;

// Machine-generated or binary paths: counted by git, but not reviewable by hand.
const GENERATED = [
  /(^|\/)package-lock\.json$/,
  /(^|\/)pubspec\.lock$/,
  /(^|\/)(yarn\.lock|pnpm-lock\.yaml)$/,
  /\.pbxproj$/,
  /\.xcscheme$/,
  /(^|\/)Assets\.xcassets\//,
  /(^|\/)mipmap-[^/]+\//,
  /\.(png|jpe?g|gif|webp|ico|ttf|otf|woff2?)$/i,
];

export function isGenerated(path) {
  return GENERATED.some((pattern) => pattern.test(path));
}

/**
 * Parses `git diff --numstat` output and returns the reviewable line count
 * (added + deleted, ignoring generated files and binaries shown as "-").
 */
export function countChangedLines(numstat) {
  let total = 0;
  for (const line of numstat.split('\n')) {
    const [added, deleted, ...rest] = line.split('\t');
    const path = rest.join('\t');
    if (!path || !/^\d+$/.test(added) || !/^\d+$/.test(deleted) || isGenerated(path)) continue;
    total += Number(added) + Number(deleted);
  }
  return total;
}

/**
 * Returns null when the change fits the limit, otherwise a human-readable reason.
 */
export function validatePullRequestSize(numstat, limit = MAX_CHANGED_LINES) {
  const total = countChangedLines(numstat);
  return total <= limit
    ? null
    : `${total} changed lines (generated files, lock files and binaries excluded) exceed the limit of ${limit}: split the work into smaller pull requests`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const range = process.argv[2];
  if (!range || !/^[0-9a-zA-Z._/~^-]+(\.\.\.?[0-9a-zA-Z._/~^-]+)?$/.test(range)) {
    console.error('Usage: node scripts/check-pr-size.js <base>...<head>');
    process.exit(2);
  }
  const numstat = execFileSync('git', ['diff', '--numstat', range], { encoding: 'utf8' });
  const problem = validatePullRequestSize(numstat);
  if (problem) {
    console.error(`Pull request size check failed: ${problem}`);
    process.exit(1);
  }
  console.log(`Pull request size OK (${countChangedLines(numstat)} of ${MAX_CHANGED_LINES} lines).`);
}
