import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const REQUIRED_CHECKS = Object.freeze([
  'Branch naming and flow',
  'Backend lint',
  'Backend tests',
  'Flutter lint',
  'Flutter tests',
]);

/**
 * Evaluates the JSON returned by GitHub's "get branch protection" API.
 * Returns one row per rule: { rule, configured, expected, ok }.
 * "Creator votes not counted" maps to require_last_push_approval: the author of the
 * most recent push cannot supply the approval that lets their own change merge.
 */
export function evaluateProtection(protection, requiredChecks = REQUIRED_CHECKS) {
  const reviews = protection?.required_pull_request_reviews;
  const approvers = reviews?.required_approving_review_count;
  const contexts = protection?.required_status_checks?.contexts ?? [];
  const lastPushApproval = reviews?.require_last_push_approval;
  const staleDismissed = reviews?.dismiss_stale_reviews;
  return [
    {
      rule: 'Minimum approvers',
      configured: Number.isInteger(approvers) ? approvers : 'not set',
      expected: '>= 1',
      ok: Number.isInteger(approvers) && approvers >= 1,
    },
    {
      rule: 'Creator votes not counted',
      configured: lastPushApproval === undefined ? 'not set' : String(lastPushApproval),
      expected: 'true',
      ok: lastPushApproval === true,
    },
    {
      rule: 'Votes reset on new pushes',
      configured: staleDismissed === undefined ? 'not set' : String(staleDismissed),
      expected: 'true',
      ok: staleDismissed === true,
    },
    ...requiredChecks.map((check) => ({
      rule: `Status check "${check}" required`,
      configured: contexts.includes(check) ? 'required' : 'missing',
      expected: 'required',
      ok: contexts.includes(check),
    })),
    {
      rule: 'Force pushes disallowed',
      configured: String(protection?.allow_force_pushes?.enabled ?? 'not set'),
      expected: 'false',
      ok: protection?.allow_force_pushes?.enabled === false,
    },
    {
      rule: 'Deletion disallowed',
      configured: String(protection?.allow_deletions?.enabled ?? 'not set'),
      expected: 'false',
      ok: protection?.allow_deletions?.enabled === false,
    },
  ];
}

/** Formats rows as Markdown table lines ready to paste into the recorded protection state. */
export function formatRows(branch, rows) {
  return rows.map((r) => `| ${branch} | ${r.rule} | ${r.configured} | ${r.expected} | ${r.ok ? 'pass' : 'FAIL'} |`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const branch = process.argv[2];
  if (!branch) {
    console.error('Usage: node verify-branch-protection.js <branch> < protection.json');
    process.exit(2);
  }
  let protection;
  try {
    protection = JSON.parse(readFileSync(0, 'utf8'));
  } catch {
    console.error(`FAIL ${branch}: protection settings could not be read (branch not protected?)`);
    process.exit(1);
  }
  // The pipeline's check names come from REQUIRED_CHECKS (comma-separated) when set.
  const fromEnv = (process.env.REQUIRED_CHECKS ?? '').split(',').map((c) => c.trim()).filter(Boolean);
  const rows = evaluateProtection(protection, fromEnv.length > 0 ? fromEnv : REQUIRED_CHECKS);
  console.log(formatRows(branch, rows).join('\n'));
  process.exit(rows.every((r) => r.ok) ? 0 : 1);
}
