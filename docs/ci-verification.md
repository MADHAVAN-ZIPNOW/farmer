# CI verification

The repository remote is Azure DevOps, so the GitHub Actions workflow in
`.github/workflows/ci.yml` does not execute against it. The lint and test jobs
were therefore run locally with the exact commands the workflow uses, from a
clean checkout state of branch `feature/2194-farmerapp-1-project-setup-ci-part9`.

| CI job            | Command                                                  | Result |
| ----------------- | -------------------------------------------------------- | ------ |
| Backend lint      | `npm ci && npm run lint` (in `backend`)                  | pass: "Lint passed." |
| Backend tests     | `npm run test:coverage` (in `backend`)                   | pass: 69 tests, 0 failed; coverage 100% lines, 91.38% branches, 93.33% functions (gate 60%) |
| Flutter lint      | `dart format --output=none --set-exit-if-changed .`      | pass: 0 files changed |
|                   | `flutter analyze --fatal-infos` (in `mobile`)            | pass: No issues found |
| Flutter tests     | `flutter test` (in `mobile`)                             | pass: all 7 tests passed |

Environment: Node, Dart SDK 3.13.4 (stable), Flutter stable.

The first run of the format check failed for `mobile/test/app_test.dart` and
`mobile/test/lint_rules_test.dart` (formatting only). Both files were formatted
with `dart format`, and the check was re-run to the result shown above.

Note: the Node version in the `lint` job is 20 and in the `test` job is 22, as
defined in the workflow; the local run used the installed Node.
