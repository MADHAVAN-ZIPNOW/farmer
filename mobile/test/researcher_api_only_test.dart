import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'test_support.dart';

void main() {
  testWidgets('sign-up and sign-in offer no researcher role or screen', (
    WidgetTester tester,
  ) async {
    await pumpApp(tester, RecordingAuthRepository());

    expect(find.textContaining('esearcher'), findsNothing);
    expect(find.byType(DropdownButton), findsNothing);
    expect(find.byType(Radio), findsNothing);
  });

  test('app sources and localization have no researcher UI', () {
    final Iterable<File> files = Directory('lib')
        .listSync(recursive: true)
        .whereType<File>()
        .where((File f) => f.path.endsWith('.dart') || f.path.endsWith('.arb'));
    expect(files, isNotEmpty);
    for (final File file in files) {
      expect(
        file.readAsStringSync().toLowerCase(),
        isNot(contains('researcher')),
        reason: '${file.path} mentions researchers; they use the API only',
      );
    }
  });
}
