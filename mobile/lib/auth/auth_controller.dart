import 'package:flutter/foundation.dart';

import 'auth_repository.dart';

/// Holds the sign-in state of the app (exposed through Provider).
class AuthController extends ChangeNotifier {
  AuthController(this._repository);

  final AuthRepository _repository;

  String? _token;
  bool _busy = false;
  AuthFailure? _failure;

  /// Session token for authenticated API calls; null when signed out.
  String? get token => _token;
  bool get isSignedIn => _token != null;
  bool get isBusy => _busy;
  AuthFailure? get failure => _failure;

  Future<void> signIn(String email, String password) =>
      _run(() => _repository.signIn(email: email, password: password));

  Future<void> signUp(SignUpData data) => _run(() => _repository.signUp(data));

  void signOut() {
    _token = null;
    notifyListeners();
  }

  void clearFailure() {
    if (_failure == null) return;
    _failure = null;
    notifyListeners();
  }

  Future<void> _run(Future<String> Function() request) async {
    if (_busy) return;
    _busy = true;
    _failure = null;
    notifyListeners();
    try {
      _token = await request();
    } on AuthException catch (e) {
      _failure = e.failure;
    } finally {
      _busy = false;
      notifyListeners();
    }
  }
}
