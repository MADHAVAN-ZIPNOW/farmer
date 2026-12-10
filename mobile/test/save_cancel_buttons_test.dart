import 'package:farmerapp/l10n/app_localizations.dart';
import 'package:farmerapp/widgets/save_cancel_buttons.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Future<void> pumpButtons(
  WidgetTester tester, {
  VoidCallback? onSave,
  VoidCallback? onCancel,
  bool busy = false,
}) {
  return tester.pumpWidget(
    MaterialApp(
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: Scaffold(
        body: SaveCancelButtons(
          onSave: onSave,
          onCancel: onCancel ?? () {},
          busy: busy,
        ),
      ),
    ),
  );
}

void main() {
  testWidgets('shows Cancel and Save and calls the matching callback', (
    WidgetTester tester,
  ) async {
    int saved = 0;
    int cancelled = 0;
    await pumpButtons(
      tester,
      onSave: () => saved++,
      onCancel: () => cancelled++,
    );

    await tester.tap(find.text('Save'));
    await tester.tap(find.text('Cancel'));

    expect(saved, 1);
    expect(cancelled, 1);
  });

  testWidgets('disables both buttons and shows progress while busy', (
    WidgetTester tester,
  ) async {
    await pumpButtons(tester, onSave: () {}, busy: true);

    expect(find.byType(CircularProgressIndicator), findsOneWidget);
    expect(
      tester.widget<FilledButton>(find.byType(FilledButton)).onPressed,
      isNull,
    );
    expect(
      tester.widget<OutlinedButton>(find.byType(OutlinedButton)).onPressed,
      isNull,
    );
  });

  testWidgets('null onSave disables Save but Cancel still works', (
    WidgetTester tester,
  ) async {
    int cancelled = 0;
    await pumpButtons(tester, onCancel: () => cancelled++);

    expect(
      tester.widget<FilledButton>(find.byType(FilledButton)).onPressed,
      isNull,
    );
    await tester.tap(find.text('Cancel'));
    expect(cancelled, 1);
  });
}
