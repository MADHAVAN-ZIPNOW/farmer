import 'dart:io';

import 'package:farmerapp/theme/app_theme.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('theme uses the defined brand colors', () {
    final theme = AppTheme.light();
    expect(theme.colorScheme.secondary, AppColors.secondary);
    expect(theme.colorScheme.error, AppColors.error);
    expect(theme.scaffoldBackgroundColor, AppColors.background);
  });

  test('screens contain no hard-coded user-facing text', () {
    final RegExp literal = RegExp(
      r'''(Text\(\s*|labelText:\s*|hintText:\s*|tooltip:\s*)['"]''',
    );
    final Iterable<File> sources = Directory('lib')
        .listSync(recursive: true)
        .whereType<File>()
        .where(
          (File f) =>
              f.path.endsWith('.dart') &&
              !f.path.replaceAll('\\', '/').contains('lib/l10n/'),
        );
    for (final File file in sources) {
      expect(
        literal.hasMatch(file.readAsStringSync()),
        isFalse,
        reason: '${file.path} has a literal that belongs in app_en.arb',
      );
    }
  });
}
