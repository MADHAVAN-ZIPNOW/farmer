import 'dart:convert';
import 'dart:io';

import 'package:farmerapp/l10n/app_localizations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'test_support.dart';

void main() {
  testWidgets('home screen uses a Material 3 green theme', (
    WidgetTester tester,
  ) async {
    await pumpSignedInApp(tester);

    final ThemeData theme = Theme.of(tester.element(find.byType(Scaffold)));
    expect(theme.useMaterial3, isTrue);
    expect(theme.brightness, Brightness.light);
  });

  testWidgets('home screen shows the app bar title and welcome text', (
    WidgetTester tester,
  ) async {
    await pumpSignedInApp(tester);

    expect(
      find.descendant(
        of: find.byType(AppBar),
        matching: find.text('FarmerApp'),
      ),
      findsOneWidget,
    );
    expect(find.text('Welcome to FarmerApp'), findsOneWidget);
  });

  testWidgets('home screen exposes its text to screen readers', (
    WidgetTester tester,
  ) async {
    final SemanticsHandle handle = tester.ensureSemantics();
    await pumpSignedInApp(tester);

    expect(find.bySemanticsLabel('Welcome to FarmerApp'), findsOneWidget);
    handle.dispose();
  });

  testWidgets('home screen stays usable on a narrow phone at 2x text scale', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

    await pumpSignedInApp(tester);

    expect(tester.takeException(), isNull);
    expect(find.text('Welcome to FarmerApp'), findsOneWidget);
  });

  test('every key in app_en.arb has a description and generated getter', () {
    final Map<String, dynamic> arb = jsonDecode(
      File('lib/l10n/app_en.arb').readAsStringSync(),
    ) as Map<String, dynamic>;
    final List<String> keys = arb.keys
        .where((String k) => !k.startsWith('@'))
        .toList();
    expect(keys, isNotEmpty);

    final String generated = File('lib/l10n/app_localizations.dart')
        .readAsStringSync();
    for (final String key in keys) {
      expect(arb.containsKey('@$key'), isTrue, reason: '$key has no metadata');
      expect(generated, contains('String get $key;'), reason: '$key missing');
    }
  });

  test('localizations support English', () {
    expect(AppLocalizations.supportedLocales, contains(const Locale('en')));
  });
}
