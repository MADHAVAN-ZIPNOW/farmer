import 'package:farmerapp/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'test_support.dart';

void main() {
  testWidgets('FarmerApp renders localized title and welcome text', (
    WidgetTester tester,
  ) async {
    await pumpSignedInApp(tester);

    final AppLocalizations l10n = AppLocalizations.of(
      tester.element(find.byType(Scaffold)),
    );
    expect(find.text(l10n.appTitle), findsOneWidget);
    expect(find.text(l10n.welcomeMessage), findsOneWidget);
  });
}
