import { pathToFileURL } from 'node:url';

export const FEATURE_BRANCH = /^feature\/\d+-[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const LONG_LIVED_BRANCHES = Object.freeze(['main', 'development']);

/**
 * Returns null when the branch name follows the repository convention,
 * otherwise a human-readable reason.
 */
export function validateBranchName(name) {
  if (typeof name !== 'string' || name.trim() === '') {
    return 'branch name is empty';
  }
  if (LONG_LIVED_BRANCHES.includes(name) || FEATURE_BRANCH.test(name)) {
    return null;
  }
  return `"${name}" is not allowed: use main, development or feature/<item-id>-<name> (numeric item id, lowercase kebab-case name)`;
}

/**
 * Returns null when a pull request from `head` into `base` follows the flow
 * feature/* -> development -> main, otherwise a human-readable reason.
 */
export function validatePullRequestFlow(head, base) {
  const headError = validateBranchName(head);
  if (headError) return headError;
  if (base === 'development' && (head === 'main' || FEATURE_BRANCH.test(head))) {
    return head === 'main' ? 'main must not be merged back into development via pull request' : null;
  }
  if (base === 'main' && head === 'development') return null;
  return `pull requests into "${base}" from "${head}" are not allowed: feature branches go into development, development goes into main`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [head, base] = process.argv.slice(2);
  const problem = base ? validatePullRequestFlow(head, base) : validateBranchName(head);
  if (problem) {
    console.error(`Branch check failed: ${problem}`);
    process.exit(1);
  }
  console.log('Branch check passed.');
}
