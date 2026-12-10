# Contributing

## Branches

| Branch | Purpose | Rules |
| --- | --- | --- |
| `main` | Released, production-ready code | Protected: no direct pushes; only `development` is merged in, via pull request with passing CI and a review |
| `development` | Integration branch | Feature branches are merged in via pull request with passing CI |
| `feature/<item-id>-<name>` | One backlog item each | Branch from `development`; `<item-id>` is the numeric backlog id, `<name>` is lowercase kebab-case, e.g. `feature/2194-project-setup` |

Flow: `feature/*` → `development` → `main`. CI (`.github/workflows/ci.yml`) rejects branch names and pull
request targets that break this convention, and on every pull request installs the backend dependencies from
`backend/package-lock.json` (`npm ci`), then runs the backend lint (`npm run lint`)
and tests (`npm test`) plus the Flutter lint and Flutter tests jobs.

The integration branch is named `development`, as in the task text of commit e4ea0c23 (#2294). That one name is
used in this table, in the CI triggers (`.github/workflows/ci.yml`, `on.push.branches`) and in
`LONG_LIVED_BRANCHES` in `backend/scripts/check-branch-name.js`. If the manager chooses a different name, change
it in all three places together and create the branch in the repository under the same name.

### Integration branch name: decision (sub-task #2304)

**Integration branch: `development`.** The engineering rules say `develop`, the backlog task text (#2294, #2304)
says `development`. The conflict is resolved in favour of the task text, because it is the manager's instruction
for this project and it is the branch that already exists as `origin/development`. In this repository `develop`
is not a branch and must not be created; wherever the engineering rules say `develop`, read `development`.

The name is identical in the table above, in the CI triggers (`.github/workflows/ci.yml`, `on.push.branches`),
in `LONG_LIVED_BRANCHES` in `backend/scripts/check-branch-name.js`, and in `scripts/setup-branches.sh`, which
creates `development` if it is missing. The manager's own reply, if it ever names a different branch, replaces
this record: change all of those places together, push the new name, retarget open pull requests, then delete
`origin/development`.

### Branches present in the repository

Read from the refs listed in `docs/secret-scan-evidence.txt` (scan run 2026-12-09, 35 refs):

- `origin/main` and `origin/development` exist.
- Every pushed feature branch matches `feature/<item-id>-<short-name>` (for example
  `origin/feature/2194-project-setup`, the work item id followed by one short descriptive name, with no extra
  identifier segment); `check-branch-name.js` enforces this in CI.
- One local-only branch, `rescue-a5d0e91`, does not follow the convention. It is never pushed or used for a pull
  request; delete it with `git branch -D rescue-a5d0e91` once its content is no longer needed.
- That the `main` branch is protected is **not** shown by these refs; see "Protecting `main`" below.

You can check a name locally: `node backend/scripts/check-branch-name.js feature/12-my-change`.

## Pull request size

A pull request may change at most **400 lines** (added + deleted). Lock files, generated platform
scaffolding (Xcode project files, asset catalogs) and binary images are not counted, but should be
committed in their own pull request. Larger work is split into a series of pull requests that each
stay within the limit. CI enforces this; check locally with
`node backend/scripts/check-pr-size.js origin/development...HEAD`.

## Commit messages

Every commit subject uses `<type>(<scope>): <summary>`:

- `type` is one of `feat`, `fix`, `test`, `docs`, `refactor`.
- `scope` is lowercase kebab-case (`/` allowed), e.g. `auth`, `ci`, `mobile/api`.
- `summary` is a specific description; generic ones such as `initial commit`, `update`, `final`, `wip` or `address review comments` are rejected, and
  it must be at least three words naming what changed. Name the sub-task in the commit body, e.g.
  `fix(ci): reject generic commit summaries` with the line `Sub-task: #2285`.

Example: `fix(ci): run commit message check on pull requests`.

Enable the local `commit-msg` hook once per clone with `git config core.hooksPath .githooks`. CI also checks every
non-merge commit of a pull request (`node backend/scripts/check-commit-message.js --range <base>..<head>`).
Existing commits such as `Initial commit` were made before this rule and are not rewritten, because that would
change the shared history; the check only applies to new commits in a pull request.

## Review of commit fef872d8 (sub-task: Git discipline)

Commit `fef872d8c8e3d7fccce2517413d2774719237b89` (`Initial commit`, a three-line `README.md` change) was made
directly on `development`, without a feature branch, a pull request or a TeamPulse confirmation. That breaks the flow
above. A pushed commit is not rewritten, so it is handled like this:

- It is submitted for TeamPulse review through the pull request of the feature branch that contains it
  (`feature/2194-farmerapp-1-project-setup-ci-part7`, target `development`). The pull request description must name
  `fef872d8` so the reviewer sees it.
- Its status is **pending TeamPulse confirmation**. It is not accepted on `development` until TeamPulse confirms it
  and a reviewer approves that pull request. If TeamPulse rejects it, the change is reverted with a new commit on a
  feature branch, never by a direct push.
- From now on nothing reaches `development` or `main` by a direct push. Every change goes: new
  `feature/<item-id>-<short-name>` branch from `development` → pull request → passing CI → TeamPulse confirmation
  and review → merge. A commit made directly on `development` or `main` is treated as a defect and put through
  this same review.

## Protecting `main`

Branch protection is a repository setting, not a file, so the files alone cannot prove it is active. It applies to
both `main` and `development`: a pull request with a minimum of one approver (at least 1) and creator votes not
counted (GitHub setting `require_last_push_approval`; on Azure DevOps, "Allow requestors to approve their own
changes" off), the `Branch naming and flow`, `Backend lint`, `Backend tests` and `Flutter lint` and `Flutter tests` status
checks passing, no force pushes and no deletion.

On a GitHub repository, an admin applies and then verifies it with the GitHub CLI:

```sh
export MAIN_BRANCH=main INTEGRATION_BRANCH=development   # the script has no defaults
export REQUIRED_CHECKS="Branch naming and flow,Backend lint,Backend tests,Flutter lint,Flutter tests"
scripts/setup-branches.sh apply  <owner>/<repo>   # creates `development` if missing, applies the rules, then verifies
scripts/setup-branches.sh verify <owner>/<repo>   # reads the live settings back; exits 1 if any rule is missing
```

`verify` checks each rule's configured value (`backend/scripts/verify-branch-protection.js`, covered by
`backend/test/branch-protection.test.js`) and prints one table row per rule: branch, rule, configured value, expected
value and pass/FAIL. It fails if the minimum approvers value is below 1, creator votes are counted, votes are not
reset on new pushes (`dismiss_stale_reviews`), a required CI check is missing, or force pushes or deletion are
allowed. Paste the rows
into the table below once it has been run, with the date and who ran it. Until then, protection is **not
confirmed**. This is available on free public repositories; on free private repositories GitHub does not enforce it,
so rely on the CI checks and review discipline. The current `origin` remote is Azure DevOps, where the equivalent is
Repos → Branches → Branch policies on each branch (minimum one reviewer, build validation, no force push or deletion
through the Contribute permissions).

### Recorded protection state

Not yet recorded: no live repository with admin access was reachable when this was written, so `verify` has not been
run against one. Record each run here, one row per rule and branch:

Run on: _date_ by _name_ against _owner/repo_

| Branch | Rule | Configured value | Expected | Result |
| --- | --- | --- | --- | --- |
| main | Minimum approvers | _not yet run_ | >= 1 | _pending_ |
| main | Creator votes not counted | _not yet run_ | true | _pending_ |
