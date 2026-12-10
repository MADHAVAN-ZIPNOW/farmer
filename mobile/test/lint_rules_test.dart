import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

void main() {
  final String options = File('analysis_options.yaml').readAsStringSync();

  test('analysis options ban print() as an error', () {
    expect(options, contains('avoid_print: error'));
    expect(options, contains('avoid_print: true'));
  });

  test('analysis options enforce null-safety lints', () {
    for (final String rule in <String>[
      'unnecessary_non_null_assertion: error',
      'unnecessary_null_checks: error',
      'invalid_null_aware_operator: error',
      'unnecessary_late: error',
    ]) {
      expect(options, contains(rule));
    }
  });

  test('app sources contain no print() calls', () {
    final Iterable<File> sources = Directory('lib')
        .listSync(recursive: true)
        .whereType<File>()
        .where((File f) => f.path.endsWith('.dart'));
    for (final File file in sources) {
      expect(
        RegExp(r'(^|[^\w.])print\(').hasMatch(file.readAsStringSync()),
        isFalse,
        reason: '${file.path} calls print()',
      );
    }
  });

  group('localization', () {
    final Iterable<File> sources = Directory('lib')
        .listSync(recursive: true)
        .whereType<File>()
        .where(
          (File f) =>
              f.path.endsWith('.dart') &&
              !f.path.replaceAll('\\', '/').contains('lib/l10n/'),
        );
    final RegExp textLiteral = RegExp(
      r'''\b(?:Text|SelectableText|Text\.rich)\(\s*r?["']''',
    );
    final RegExp namedLiteral = RegExp(
      r'''\b(?:title|label|labelText|hintText|helperText|errorText|tooltip|'''
      r'''semanticLabel|semanticsLabel|message)\s*:\s*r?["']''',
    );

    test('widgets contain no literal user-facing strings', () {
      for (final File file in sources) {
        final String code = file.readAsStringSync();
        expect(
          textLiteral.hasMatch(code),
          isFalse,
          reason: '${file.path} has a literal string in Text(); use l10n',
        );
        expect(
          namedLiteral.hasMatch(code),
          isFalse,
          reason: '${file.path} has a literal user-facing argument; use l10n',
        );
      }
    });

    test('the literal detector flags offending code', () {
      expect(textLiteral.hasMatch("Text('Hello')"), isTrue);
      expect(namedLiteral.hasMatch('MaterialApp(title: "X")'), isTrue);
      expect(textLiteral.hasMatch('Text(l10n.appTitle)'), isFalse);
    });

    test('translations are generated from the ARB template', () {
      expect(File('l10n.yaml').readAsStringSync(), contains('app_en.arb'));
      expect(
        File('lib/l10n/app_en.arb').readAsStringSync(),
        contains('"appTitle"'),
      );
    });
  });
}
