import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  test('the Flutter app is the only user interface', () {
    final Set<String> topLevel = Directory('..')
        .listSync()
        .whereType<Directory>()
        .map(
          (Directory d) =>
              d.uri.pathSegments.where((String s) => s.isNotEmpty).last,
        )
        .toSet();
    for (final String frontend in <String>[
      'web',
      'frontend',
      'client',
      'public',
    ]) {
      expect(topLevel, isNot(contains(frontend)), reason: 'no separate web UI');
    }
  });

  test('the backend serves no HTML or static files', () {
    final List<File> sources = Directory('../backend/src')
        .listSync(recursive: true)
        .whereType<File>()
        .toList();
    expect(sources, isNotEmpty);
    for (final File f in sources) {
      expect(f.path.endsWith('.html'), isFalse, reason: f.path);
      final String code = f.readAsStringSync();
      expect(code, isNot(contains('express.static')), reason: f.path);
      expect(code, isNot(contains('res.sendFile')), reason: f.path);
      expect(code, isNot(contains('res.render')), reason: f.path);
    }
  });

  test('README states there is no separate web UI', () {
    expect(
      File('../README.md').readAsStringSync(),
      contains('No separate web UI'),
    );
  });
}
