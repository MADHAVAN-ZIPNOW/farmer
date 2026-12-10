import 'dart:convert';

import 'package:http/http.dart' as http;

import '../auth/auth_repository.dart';
import 'farm_record.dart';

abstract class FarmRecordRepository {
  /// Stores [record]; throws if the server does not accept it.
  Future<void> save(FarmRecord record);
}

/// Sends farm records to the FarmerApp API as the signed-in farmer.
class HttpFarmRecordRepository implements FarmRecordRepository {
  HttpFarmRecordRepository({
    required this.token,
    http.Client? client,
    String? baseUrl,
  }) : _client = client ?? http.Client(),
       _baseUrl = requireApiBaseUrl(baseUrl);

  final String token;
  final http.Client _client;
  final String _baseUrl;

  @override
  Future<void> save(FarmRecord record) async {
    final http.Response response = await _client
        .post(
          Uri.parse('$_baseUrl/api/v1/farm-records'),
          headers: <String, String>{
            'Content-Type': 'application/json',
            'Authorization': 'Bearer $token',
          },
          body: jsonEncode(record.toJson()),
        )
        .timeout(const Duration(seconds: 20));
    if (response.statusCode != 200 && response.statusCode != 201) {
      throw http.ClientException('Saving failed (${response.statusCode})');
    }
  }
}
