import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../auth/auth_controller.dart';
import '../auth/auth_repository.dart';
import '../l10n/app_localizations.dart';

/// Log in / sign up screen. One form that toggles between both modes.
class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key});

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  static final RegExp _emailPattern = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _email = TextEditingController();
  final TextEditingController _password = TextEditingController();
  final TextEditingController _fullName = TextEditingController();
  final TextEditingController _village = TextEditingController();
  final TextEditingController _region = TextEditingController();
  bool _signUp = false;
  bool _obscure = true;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _fullName.dispose();
    _village.dispose();
    _region.dispose();
    super.dispose();
  }

  Future<void> _submit(AuthController auth) async {
    if (!_formKey.currentState!.validate()) return;
    final String email = _email.text.trim();
    if (_signUp) {
      await auth.signUp(
        SignUpData(
          email: email,
          password: _password.text,
          fullName: _fullName.text.trim(),
          village: _village.text.trim(),
          region: _region.text.trim(),
        ),
      );
    } else {
      await auth.signIn(email, _password.text);
    }
  }

  void _toggleMode(AuthController auth) {
    auth.clearFailure();
    _formKey.currentState?.reset();
    setState(() => _signUp = !_signUp);
  }

  String? _required(String? value, AppLocalizations l10n) =>
      (value == null || value.trim().isEmpty) ? l10n.fieldRequired : null;

  String _failureText(AuthFailure failure, AppLocalizations l10n) =>
      switch (failure) {
        AuthFailure.invalidCredentials => l10n.authInvalidCredentials,
        AuthFailure.emailTaken => l10n.authEmailTaken,
        AuthFailure.network => l10n.authNetwork,
        AuthFailure.server => l10n.authServer,
      };

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final AuthController auth = context.watch<AuthController>();
    final ThemeData theme = Theme.of(context);
    final bool busy = auth.isBusy;
    final String title = _signUp ? l10n.signUpTitle : l10n.signInTitle;

    return Scaffold(
      appBar: AppBar(title: Text(l10n.appTitle)),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Form(
                key: _formKey,
                child: AutofillGroup(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: <Widget>[
                      Semantics(
                        header: true,
                        child: Text(
                          title,
                          style: theme.textTheme.headlineSmall,
                        ),
                      ),
                      const SizedBox(height: 24),
                      if (_signUp) ...<Widget>[
                        TextFormField(
                          controller: _fullName,
                          enabled: !busy,
                          decoration: InputDecoration(
                            labelText: l10n.fullNameLabel,
                            prefixIcon: const Icon(Icons.person_outline),
                          ),
                          keyboardType: TextInputType.name,
                          textCapitalization: TextCapitalization.words,
                          textInputAction: TextInputAction.next,
                          autofillHints: const <String>[AutofillHints.name],
                          validator: (String? v) => _required(v, l10n),
                        ),
                        const SizedBox(height: 16),
                        TextFormField(
                          controller: _village,
                          enabled: !busy,
                          decoration: InputDecoration(
                            labelText: l10n.villageLabel,
                            prefixIcon: const Icon(Icons.home_outlined),
                          ),
                          textCapitalization: TextCapitalization.words,
                          textInputAction: TextInputAction.next,
                          autofillHints: const <String>[
                            AutofillHints.addressCity,
                          ],
                          validator: (String? v) => _required(v, l10n),
                        ),
                        const SizedBox(height: 16),
                        TextFormField(
                          controller: _region,
                          enabled: !busy,
                          decoration: InputDecoration(
                            labelText: l10n.regionLabel,
                            prefixIcon: const Icon(Icons.map_outlined),
                          ),
                          textCapitalization: TextCapitalization.words,
                          textInputAction: TextInputAction.next,
                          autofillHints: const <String>[
                            AutofillHints.addressState,
                          ],
                          validator: (String? v) => _required(v, l10n),
                        ),
                        const SizedBox(height: 16),
                      ],
                      TextFormField(
                        controller: _email,
                        enabled: !busy,
                        decoration: InputDecoration(
                          labelText: l10n.emailLabel,
                          prefixIcon: const Icon(Icons.email_outlined),
                        ),
                        keyboardType: TextInputType.emailAddress,
                        textInputAction: TextInputAction.next,
                        autofillHints: const <String>[AutofillHints.email],
                        validator: (String? v) {
                          final String value = v?.trim() ?? '';
                          if (value.isEmpty) return l10n.emailRequired;
                          return _emailPattern.hasMatch(value)
                              ? null
                              : l10n.emailInvalid;
                        },
                      ),
                      const SizedBox(height: 16),
                      TextFormField(
                        controller: _password,
                        enabled: !busy,
                        obscureText: _obscure,
                        decoration: InputDecoration(
                          labelText: l10n.passwordLabel,
                          prefixIcon: const Icon(Icons.lock_outline),
                          suffixIcon: IconButton(
                            tooltip: _obscure
                                ? l10n.showPassword
                                : l10n.hidePassword,
                            icon: Icon(
                              _obscure
                                  ? Icons.visibility_outlined
                                  : Icons.visibility_off_outlined,
                            ),
                            onPressed: () =>
                                setState(() => _obscure = !_obscure),
                          ),
                        ),
                        textInputAction: TextInputAction.done,
                        autofillHints: <String>[
                          _signUp
                              ? AutofillHints.newPassword
                              : AutofillHints.password,
                        ],
                        onFieldSubmitted: (_) => _submit(auth),
                        validator: (String? v) {
                          final String value = v ?? '';
                          if (value.isEmpty) return l10n.passwordRequired;
                          return _signUp && value.length < 8
                              ? l10n.passwordTooShort
                              : null;
                        },
                      ),
                      if (auth.failure != null) ...<Widget>[
                        const SizedBox(height: 16),
                        Semantics(
                          liveRegion: true,
                          child: Text(
                            _failureText(auth.failure!, l10n),
                            style: TextStyle(color: theme.colorScheme.error),
                          ),
                        ),
                      ],
                      const SizedBox(height: 24),
                      FilledButton(
                        onPressed: busy ? null : () => _submit(auth),
                        child: busy
                            ? const SizedBox(
                                height: 20,
                                width: 20,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : Text(title),
                      ),
                      const SizedBox(height: 8),
                      TextButton(
                        onPressed: busy ? null : () => _toggleMode(auth),
                        child: Text(
                          _signUp ? l10n.switchToSignIn : l10n.switchToSignUp,
                          textAlign: TextAlign.center,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
