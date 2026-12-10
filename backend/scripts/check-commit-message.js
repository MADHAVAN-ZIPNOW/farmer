import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const COMMIT_TYPES = Object.freeze(['feat', 'fix', 'test', 'docs', 'refactor']);
export const COMMIT_SUBJECT = new RegExp(`^(${COMMIT_TYPES.join('|')})\\(([a-z0-9]+(?:[-/][a-z0-9]+)*)\\): (\\S.*)$`);
const GENERIC_SUMMARIES = Object.freeze(['initial commit', 'update', 'updates', 'changes', 'wip', 'fix', 'fixes', 'final', 'misc', 'stuff',
  'address review comments', 'address review feedback', 'review comments', 'review fixes', 'fix review comments',
]);
const MIN_SUMMARY_WORDS = 3;

/**
 * Returns null when the first line of a commit message follows
 * '<type>(<scope>): <summary>', otherwise a human-readable reason.
 */
export function validateCommitMessage(message) {
  if (typeof message !== 'string' || message.trim() === '') return 'commit message is empty';
  const subject = message.split(/\r?\n/)[0];
  const match = COMMIT_SUBJECT.exec(subject);
  if (!match) {
    return `"${subject}" is not allowed: use <type>(<scope>): <summary> with type ${COMMIT_TYPES.join(', ')} and a lowercase kebab-case scope`;
  }
  if (GENERIC_SUMMARIES.includes(match[3].trim().toLowerCase())) {
    return `"${subject}" is not allowed: the summary "${match[3]}" is too generic`;
  }
  if (match[3].trim().split(/\s+/).length < MIN_SUMMARY_WORDS) {
    return `"${subject}" is not allowed: the summary must say what changed in at least ${MIN_SUMMARY_WORDS} words`;
  }
  return null;
}

function checkRange(range) {
  const out = execFileSync('git', ['log', '--no-merges', '--format=%H%x1f%B%x1e', range], { encoding: 'utf8' });
  return out
    .split('\x1e')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .flatMap((entry) => {
      const [hash, message] = entry.split('\x1f');
      const problem = validateCommitMessage(message);
      return problem ? [`${hash.slice(0, 8)}: ${problem}`] : [];
    });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, value] = process.argv.slice(2);
  let problems;
  if (mode === '--file') problems = [validateCommitMessage(readFileSync(value, 'utf8'))].filter(Boolean);
  else if (mode === '--range') problems = checkRange(value);
  else {
    console.error('Usage: check-commit-message.js --file <message-file> | --range <git-range>');
    process.exit(2);
  }
  if (problems.length > 0) {
    console.error(`Commit message check failed:\n${problems.join('\n')}`);
    process.exit(1);
  }
  console.log('Commit message check passed.');
}
