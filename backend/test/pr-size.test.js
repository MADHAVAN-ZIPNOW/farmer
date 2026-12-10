import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countChangedLines, isGenerated, validatePullRequestSize } from '../scripts/check-pr-size.js';

test('counts added and deleted lines of hand-written files', () => {
  assert.equal(countChangedLines('10\t5\tsrc/app.js\n3\t0\tREADME.md\n'), 18);
});

test('ignores lock files, scaffolding, images and binary entries', () => {
  const numstat = [
    '2153\t0\tbackend/package-lock.json',
    '226\t0\tmobile/pubspec.lock',
    '647\t0\tmobile/ios/Runner.xcodeproj/project.pbxproj',
    '-\t-\tmobile/android/app/src/main/res/mipmap-hdpi/ic_launcher.png',
    '7\t3\tsrc/app.js',
  ].join('\n');
  assert.equal(countChangedLines(numstat), 10);
});

test('recognises generated paths', () => {
  assert.equal(isGenerated('mobile/ios/Runner/Assets.xcassets/AppIcon.appiconset/Contents.json'), true);
  assert.equal(isGenerated('backend/src/app.js'), false);
});

test('accepts exactly 400 lines and rejects 401', () => {
  assert.equal(validatePullRequestSize('400\t0\tsrc/a.js'), null);
  assert.match(validatePullRequestSize('401\t0\tsrc/a.js'), /401 changed lines/);
});
