import 'package:farmerapp/auth/auth_repository.dart';
import 'package:farmerapp/farm/farm_record.dart';
import 'package:farmerapp/farm/farm_record_repository.dart';
import 'package:farmerapp/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

/// Repository double that records calls and can be told to fail.
class RecordingAuthRepository implements AuthRepository {
  RecordingAuthRepository({this.failure});

  final AuthFailure? failure;
  final List<String> calls = <String>[];
  SignUpData? lastSignUp;

  @override
  Future<String> signIn({
    required String email,
    required String password,
  }) async {
    calls.add('signIn:$email:$password');
    if (failure != null) throw AuthException(failure!);
    return 'token';
  }

  @override
  Future<String> signUp(SignUpData data) async {
    calls.add('signUp');
    lastSignUp = data;
    if (failure != null) throw AuthException(failure!);
    return 'token';
  }
}

/// Pumps the app with [repository] and settles the first frame.
Future<void> pumpApp(
  WidgetTester tester,
  RecordingAuthRepository repository,
) async {
  await tester.pumpWidget(
    FarmerApp(repository: repository, recordsFor: (_) => _NoopRecords()),
  );
  await tester.pumpAndSettle();
}

/// Pumps the app and logs in so the home screen is showing.
Future<void> pumpSignedInApp(WidgetTester tester) async {
  await pumpApp(tester, RecordingAuthRepository());
  await tester.enterText(find.byType(TextFormField).at(0), 'a@b.co');
  await tester.enterText(find.byType(TextFormField).at(1), 'secret');
  await tester.tap(find.byType(FilledButton));
  await tester.pumpAndSettle();
}

class _NoopRecords implements FarmRecordRepository {
  @override
  Future<void> save(FarmRecord record) async {}
}
