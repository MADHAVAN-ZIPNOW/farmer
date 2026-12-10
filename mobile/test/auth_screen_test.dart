import 'package:farmerapp/auth/auth_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'test_support.dart';

void main() {
  testWidgets('starts on log in with email and password only', (
    WidgetTester tester,
  ) async {
    await pumpApp(tester, RecordingAuthRepository());
    expect(find.byType(TextFormField), findsNWidgets(2));
    expect(find.text('Email'), findsOneWidget);
    expect(find.text('Password'), findsOneWidget);
    expect(find.text('Full name'), findsNothing);
  });

  testWidgets('submit button reads Log in, then Sign up after switching', (
    WidgetTester tester,
  ) async {
    await pumpApp(tester, RecordingAuthRepository());
    expect(find.widgetWithText(FilledButton, 'Log in'), findsOneWidget);
    expect(find.text('New here? Sign up'), findsOneWidget);
    await tester.tap(find.byType(TextButton));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(FilledButton, 'Sign up'), findsOneWidget);
    expect(find.text('Already have an account? Log in'), findsOneWidget);
  });

  testWidgets('validates empty and malformed input without calling the API', (
    WidgetTester tester,
  ) async {
    final RecordingAuthRepository repo = RecordingAuthRepository();
    await pumpApp(tester, repo);
    await tester.tap(find.byType(FilledButton));
    await tester.pump();
    expect(find.text('Enter your email address'), findsOneWidget);
    expect(find.text('Enter your password'), findsOneWidget);

    await tester.enterText(find.byType(TextFormField).at(0), 'not-an-email');
    await tester.tap(find.byType(FilledButton));
    await tester.pump();
    expect(find.text('Enter a valid email address'), findsOneWidget);
    expect(repo.calls, isEmpty);
  });

  testWidgets('sign up collects all five fields and enforces password length', (
    WidgetTester tester,
  ) async {
    final RecordingAuthRepository repo = RecordingAuthRepository();
    await pumpApp(tester, repo);
    await tester.tap(find.byType(TextButton));
    await tester.pumpAndSettle();
    expect(find.byType(TextFormField), findsNWidgets(5));

    final Finder fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), '  Asha Rao ');
    await tester.enterText(fields.at(1), 'Kota');
    await tester.enterText(fields.at(2), 'Rajasthan');
    await tester.enterText(fields.at(3), 'asha@farm.in');
    await tester.enterText(fields.at(4), 'short');
    await tester.tap(find.byType(FilledButton));
    await tester.pump();
    expect(find.text('Use at least 8 characters'), findsOneWidget);
    expect(repo.calls, isEmpty);

    await tester.enterText(fields.at(4), 'longenough');
    await tester.tap(find.byType(FilledButton));
    await tester.pumpAndSettle();
    expect(repo.lastSignUp?.fullName, 'Asha Rao');
    expect(repo.lastSignUp?.village, 'Kota');
    expect(repo.lastSignUp?.region, 'Rajasthan');
    expect(repo.lastSignUp?.email, 'asha@farm.in');
    expect(find.text('Welcome to FarmerApp'), findsOneWidget);
  });

  testWidgets('shows a readable error when the server rejects the login', (
    WidgetTester tester,
  ) async {
    await pumpApp(
      tester,
      RecordingAuthRepository(failure: AuthFailure.invalidCredentials),
    );
    await tester.enterText(find.byType(TextFormField).at(0), 'a@b.co');
    await tester.enterText(find.byType(TextFormField).at(1), 'wrong');
    await tester.tap(find.byType(FilledButton));
    await tester.pumpAndSettle();
    expect(find.text('The email or password is not correct.'), findsOneWidget);
    expect(find.text('Welcome to FarmerApp'), findsNothing);
  });

  testWidgets('password can be revealed and the form fits a small screen', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    tester.platformDispatcher.textScaleFactorTestValue = 2;
    addTearDown(tester.view.reset);
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);

    await pumpApp(tester, RecordingAuthRepository());
    await tester.tap(find.byTooltip('Show password'));
    await tester.pump();
    expect(find.byTooltip('Hide password'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
