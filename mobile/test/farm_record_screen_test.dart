import 'package:farmerapp/farm/farm_record.dart';
import 'package:farmerapp/l10n/app_localizations.dart';
import 'package:farmerapp/screens/farm_record_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Future<void> pumpForm(
  WidgetTester tester,
  Future<void> Function(FarmRecord) onSave,
) async {
  tester.view.physicalSize = const Size(800, 1800);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(
    MaterialApp(
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      home: FarmRecordScreen(onSave: onSave),
    ),
  );
}

Future<void> fillValid(WidgetTester tester) async {
  await tester.tap(find.text('Crop type'));
  await tester.pumpAndSettle();
  await tester.tap(find.text('Maize').last);
  await tester.pumpAndSettle();
  await tester.enterText(find.bySemanticsLabel(RegExp('Production')), '1200,5');
  await tester.enterText(find.bySemanticsLabel(RegExp('Land size')), '2.5');
  await tester.enterText(find.bySemanticsLabel(RegExp('Income')), '800');
  await tester.enterText(
    find.bySemanticsLabel(RegExp('Fertilizers')),
    ' Urea ',
  );
}

void main() {
  testWidgets('shows errors and does not save an empty form', (tester) async {
    int saved = 0;
    await pumpForm(tester, (_) async => saved++);

    await tester.tap(find.text('Save'));
    await tester.pump();

    expect(find.text('Choose a crop'), findsOneWidget);
    expect(find.text('Enter a number'), findsNWidgets(3));
    expect(saved, 0);
  });

  testWidgets('rejects zero land size', (tester) async {
    await pumpForm(tester, (_) async {});
    await fillValid(tester);
    await tester.enterText(find.bySemanticsLabel(RegExp('Land size')), '0');
    await tester.tap(find.text('Save'));
    await tester.pump();

    expect(find.text('Enter a number greater than zero'), findsOneWidget);
  });

  testWidgets('saves the entered record', (tester) async {
    FarmRecord? saved;
    await pumpForm(tester, (FarmRecord r) async => saved = r);
    await fillValid(tester);

    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();

    expect(saved?.crop, CropType.maize);
    expect(saved?.productionKg, 1200.5);
    expect(saved?.landHectares, 2.5);
    expect(saved?.income, 800);
    expect(saved?.fertilizers, 'Urea');
    expect(saved?.pestOrDisease, '');
  });

  testWidgets('keeps the form and shows an error when saving fails', (
    tester,
  ) async {
    await pumpForm(tester, (_) async => throw Exception('offline'));
    await fillValid(tester);

    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();

    expect(find.textContaining('could not be saved'), findsOneWidget);
    expect(find.text('Save'), findsOneWidget);
  });
}
