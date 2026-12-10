import 'dart:convert';

import 'package:farmerapp/auth/auth_repository.dart';
import 'package:farmerapp/farm/farm_record.dart';
import 'package:farmerapp/farm/farm_record_repository.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'test_support.dart';

const FarmRecord _record = FarmRecord(
  crop: CropType.maize,
  productionKg: 10,
  landHectares: 1,
  income: 5,
);

void main() {
  test('posts the record with the bearer token', () async {
    late http.Request seen;
    final HttpFarmRecordRepository repo = HttpFarmRecordRepository(
      token: 't0k',
      baseUrl: 'https://api.test',
      client: MockClient((http.Request r) async {
        seen = r;
        return http.Response('', 201);
      }),
    );
    await repo.save(_record);
    expect(seen.url.toString(), 'https://api.test/api/v1/farm-records');
    expect(seen.headers['Authorization'], 'Bearer t0k');
    expect((jsonDecode(seen.body) as Map<String, dynamic>)['crop'], 'maize');
  });

  test('body uses the API field names and splits comma lists', () {
    const FarmRecord record = FarmRecord(
      crop: CropType.rice,
      productionKg: 800,
      landHectares: 2,
      income: 40000,
      fertilizers: 'urea, compost,',
      pestOrDisease: 'drought',
    );
    expect(record.toJson(), <String, Object>{
      'crop': 'rice',
      'productionQuantity': 800.0,
      'productionUnit': 'kg',
      'landSize': 2.0,
      'landUnit': 'hectare',
      'income': 40000.0,
      'fertilizers': <String>['urea', 'compost'],
      'problems': <String>['drought'],
    });
  });

  test('throws when the server rejects the record', () {
    final HttpFarmRecordRepository repo = HttpFarmRecordRepository(
      token: 't',
      baseUrl: 'https://api.test',
      client: MockClient((_) async => http.Response('', 500)),
    );
    expect(repo.save(_record), throwsA(isA<http.ClientException>()));
  });

  test('fails clearly when API_BASE_URL is not set', () {
    expect(() => HttpAuthRepository(), throwsStateError);
  });

  testWidgets('home screen opens the farm record form', (
    WidgetTester tester,
  ) async {
    await pumpSignedInApp(tester);
    await tester.tap(find.text('Add farm record'));
    await tester.pumpAndSettle();
    expect(find.text('Crop type'), findsOneWidget);
  });
}
