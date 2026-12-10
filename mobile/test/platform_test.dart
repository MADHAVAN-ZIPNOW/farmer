import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('mobile platforms are the primary targets', () {
    expect(Directory('android').existsSync(), isTrue);
    expect(Directory('ios').existsSync(), isTrue);
    for (final String desktop in <String>['windows', 'linux', 'macos']) {
      expect(
        Directory(desktop).existsSync(),
        isFalse,
        reason: 'no desktop target: farmers use phones',
      );
    }
  });

  test('README states the mobile-first platform decision', () {
    final String readme = File('../README.md').readAsStringSync();
    expect(readme, contains('Platform: mobile app first'));
  });
}
