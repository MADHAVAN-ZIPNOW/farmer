import 'dart:convert';

import 'package:http/http.dart' as http;

import '../auth/auth_repository.dart';

/// Thin JSON client for the FarmerApp API. Sends the sign-in token when there is one.
class FarmerApi {
  FarmerApi({this.token, http.Client? client, String? baseUrl})
    : _client = client ?? http.Client(),
      _baseUrl = requireApiBaseUrl(baseUrl);

  final String? token;
  final http.Client _client;
  final String _baseUrl;

  Map<String, String> get _headers => <String, String>{
    'Content-Type': 'application/json',
    if (token != null) 'Authorization': 'Bearer $token',
  };

  Uri _uri(String path, [Map<String, String>? query]) {
    final Map<String, String> q = <String, String>{
      for (final MapEntry<String, String> e in (query ?? <String, String>{}).entries)
        if (e.value.trim().isNotEmpty) e.key: e.value.trim(),
    };
    return Uri.parse('$_baseUrl$path').replace(queryParameters: q.isEmpty ? null : q);
  }

  Future<dynamic> _read(http.Response r) async {
    if (r.statusCode == 204 || r.body.isEmpty) return null;
    final dynamic body = jsonDecode(r.body);
    if (r.statusCode >= 200 && r.statusCode < 300) return body;
    String message = 'Request failed (${r.statusCode})';
    if (body is Map && body['error'] is Map && body['error']['message'] is String) {
      message = body['error']['message'] as String;
    }
    throw ApiException(message);
  }

  Future<dynamic> get(String path, [Map<String, String>? query]) async =>
      _read(await _client.get(_uri(path, query), headers: _headers).timeout(const Duration(seconds: 30)));

  Future<dynamic> post(String path, Map<String, Object?> body) async => _read(
    await _client
        .post(_uri(path), headers: _headers, body: jsonEncode(body))
        .timeout(const Duration(seconds: 30)),
  );

  Future<dynamic> delete(String path) async =>
      _read(await _client.delete(_uri(path), headers: _headers).timeout(const Duration(seconds: 30)));
}

class ApiException implements Exception {
  ApiException(this.message);
  final String message;
  @override
  String toString() => message;
}
