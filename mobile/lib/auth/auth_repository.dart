import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

/// Why a sign-in or sign-up request failed.
enum AuthFailure { invalidCredentials, emailTaken, network, server }

class AuthException implements Exception {
  const AuthException(this.failure);

  final AuthFailure failure;

  @override
  String toString() => 'AuthException(${failure.name})';
}

/// Details collected on the sign-up form.
class SignUpData {
  const SignUpData({
    required this.email,
    required this.password,
    required this.fullName,
    required this.village,
    required this.region,
  });

  final String email;
  final String password;
  final String fullName;
  final String village;
  final String region;
}

abstract class AuthRepository {
  /// Returns the session token or throws [AuthException].
  Future<String> signIn({required String email, required String password});

  Future<String> signUp(SignUpData data);
}

/// The API address, set at build time with `--dart-define=API_BASE_URL=...`.
const String apiBaseUrlFromEnvironment = String.fromEnvironment('API_BASE_URL');

/// Returns [override] or the build-time API address; fails if neither is set.
String requireApiBaseUrl([String? override]) {
  final String url = override ?? apiBaseUrlFromEnvironment;
  if (url.isEmpty) {
    throw StateError(
      'API_BASE_URL is not set: pass --dart-define=API_BASE_URL=<url>',
    );
  }
  return url;
}

/// Talks to the FarmerApp API.
class HttpAuthRepository implements AuthRepository {
  HttpAuthRepository({http.Client? client, String? baseUrl})
    : _client = client ?? http.Client(),
      _baseUrl = requireApiBaseUrl(baseUrl);

  final http.Client _client;
  final String _baseUrl;

  @override
  Future<String> signIn({required String email, required String password}) =>
      _post('/api/v1/auth/login', <String, String>{
        'email': email,
        'password': password,
      });

  @override
  Future<String> signUp(SignUpData data) =>
      _post('/api/v1/auth/register', <String, String>{
        'email': data.email,
        'password': data.password,
        'fullName': data.fullName,
        'village': data.village,
        'region': data.region,
      });

  Future<String> _post(String path, Map<String, String> body) async {
    final http.Response response;
    try {
      response = await _client
          .post(
            Uri.parse('$_baseUrl$path'),
            headers: const <String, String>{'Content-Type': 'application/json'},
            body: jsonEncode(body),
          )
          .timeout(const Duration(seconds: 20));
    } on Exception {
      throw const AuthException(AuthFailure.network);
    }
    switch (response.statusCode) {
      case 200:
      case 201:
        try {
          final Object? json = jsonDecode(response.body);
          if (json is Map<String, dynamic> && json['accessToken'] is String) {
            return json['accessToken'] as String;
          }
        } on FormatException {
          // Falls through to the server failure below.
        }
        throw const AuthException(AuthFailure.server);
      case 400:
      case 401:
        throw const AuthException(AuthFailure.invalidCredentials);
      case 409:
        throw const AuthException(AuthFailure.emailTaken);
      default:
        throw const AuthException(AuthFailure.server);
    }
  }
}
