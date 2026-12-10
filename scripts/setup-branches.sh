#!/usr/bin/env bash
# Applies and verifies branch protection for `main` and the integration branch (`development`)
# on a GitHub repository, using the GitHub CLI (`gh`) with a token that has repository admin rights.
#
# Required rules on both branches: pull request with at least one approving review that the author of
# the latest push cannot supply (creator votes not counted), the CI status checks
# `Branch naming and flow`, `Backend lint`, `Backend tests` and `Flutter lint` and `Flutter tests` passing,
# no force pushes, no deletion.
#
# Usage:
#   scripts/setup-branches.sh apply  <owner/repo>   create the branches if missing, then apply protection
#   scripts/setup-branches.sh verify <owner/repo>   read the applied protection back; exit 1 if any rule is missing
#   scripts/setup-branches.sh record <owner/repo> [file]
#                                                   verify, and also write the output to an evidence file
#                                                   (default protection-evidence.md); exits exactly as verify
#                                                   does, whether or not the file could be written
#
# Configuration comes from environment variables only; nothing is defaulted in this script:
#   MAIN_BRANCH          name of the release branch
#   INTEGRATION_BRANCH   name of the integration branch (protected together with MAIN_BRANCH)
#   REQUIRED_CHECKS      comma-separated names of the CI status checks (the pipeline jobs) that must pass
#   REPOSITORY           <owner>/<repo>; used when the repository argument is omitted
#
# Record the output of `verify` (see CONTRIBUTING.md) as evidence of the applied state.
set -euo pipefail

usage() {
  echo "Usage: $0 apply|verify [<owner/repo>] | record [<owner/repo> [evidence-file]]" >&2
  echo "Requires MAIN_BRANCH, INTEGRATION_BRANCH and REQUIRED_CHECKS (comma-separated) in the environment;" >&2
  echo "the repository comes from the argument or REPOSITORY." >&2
  exit 2
}

[ $# -ge 1 ] && [ $# -le 3 ] || usage
mode=$1
{ [ $# -le 2 ] || [ "$mode" = record ]; } || usage
repo=${2:-${REPOSITORY:-}}
evidence=${3:-protection-evidence.md}
for name in MAIN_BRANCH INTEGRATION_BRANCH REQUIRED_CHECKS; do
  [ -n "${!name:-}" ] || { echo "Environment variable $name is required." >&2; usage; }
done
BRANCHES=("$MAIN_BRANCH" "$INTEGRATION_BRANCH")
command -v node >/dev/null || { echo "Node.js is required." >&2; exit 2; }
CHECKS=$(node -e 'console.log(JSON.stringify(process.env.REQUIRED_CHECKS.split(",").map((c) => c.trim()).filter(Boolean)))')
export REQUIRED_CHECKS
[[ "$repo" =~ ^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$ ]] || usage
command -v gh >/dev/null || { echo "The GitHub CLI (gh) is required." >&2; exit 2; }

ensure_branch() {
  local branch=$1
  if gh api "repos/$repo/branches/$branch" >/dev/null 2>&1; then
    return
  fi
  local default_branch sha
  default_branch=$(gh api "repos/$repo" --jq .default_branch)
  sha=$(gh api "repos/$repo/git/ref/heads/$default_branch" --jq .object.sha)
  gh api -X POST "repos/$repo/git/refs" -f "ref=refs/heads/$branch" -f "sha=$sha" >/dev/null
  echo "Created branch $branch from $default_branch"
}

apply() {
  local branch=$1
  ensure_branch "$branch"
  gh api -X PUT "repos/$repo/branches/$branch/protection" --input - >/dev/null <<EOF
{
  "required_status_checks": { "strict": true, "contexts": $CHECKS },
  "enforce_admins": true,
  "required_pull_request_reviews": { "required_approving_review_count": 1, "require_last_push_approval": true, "dismiss_stale_reviews": true },
  "restrictions": null,
  "allow_force_pushes": false,
  "allow_deletions": false
}
EOF
  echo "Protection applied to $branch"
}

verify() {
  local branch=$1 json
  if ! json=$(gh api "repos/$repo/branches/$branch/protection" 2>&1); then
    echo "FAIL $branch: not protected ($json)"
    return 1
  fi
  # One Markdown table row per rule (branch | rule | configured value | expected | result);
  # exits 1 when any rule fails, including minimum approvers < 1, creator votes counted, votes not
# reset on new pushes, a required status check (the CI pipeline jobs) missing, or force pushes allowed.
  printf '%s' "$json" | node "$(dirname "$0")/../backend/scripts/verify-branch-protection.js" "$branch"
}

verify_all() {
  local rc=0 branch
  for branch in "${BRANCHES[@]}"; do
    verify "$branch" || rc=1
  done
  return $rc
}

case "$mode" in
  apply)
    for branch in "${BRANCHES[@]}"; do apply "$branch"; done
    exec "$0" verify "$repo"
    ;;
  verify)
    verify_all
    ;;
  record)
    # Capture output and status in the current shell (a pipe into tee would run the check in a
    # subshell and hide its status), then write the evidence file separately.
    status=0
    output=$(verify_all) || status=1
    printf '%s\n' "$output"
    if ! printf '%s\n' "$output" > "$evidence"; then
      echo "Warning: could not write evidence file $evidence" >&2
    fi
    exit $status
    ;;
  *) usage ;;
esac
