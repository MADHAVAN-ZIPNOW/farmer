import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'package:provider/provider.dart';

import 'auth/auth_controller.dart';
import 'auth/auth_repository.dart';
import 'farm/farm_record_repository.dart';
import 'l10n/app_localizations.dart';
import 'screens/auth_screen.dart';
import 'screens/farm_record_screen.dart';
import 'theme/app_theme.dart';

void main() {
  runApp(const FarmerApp());
}

/// Root widget of the FarmerApp mobile client.
class FarmerApp extends StatefulWidget {
  const FarmerApp({super.key, this.repository, this.recordsFor});

  /// Backend used for sign-in; defaults to the FarmerApp API.
  final AuthRepository? repository;

  /// Builds the farm record backend for a session token; defaults to the API.
  final FarmRecordRepository Function(String token)? recordsFor;

  @override
  State<FarmerApp> createState() => _FarmerAppState();
}

class _FarmerAppState extends State<FarmerApp> {
  late final AuthController _auth = AuthController(
    widget.repository ?? HttpAuthRepository(),
  );

  @override
  void dispose() {
    _auth.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ChangeNotifierProvider<AuthController>.value(
      value: _auth,
      child: _buildApp(),
    );
  }

  Widget _buildApp() {
    return MaterialApp(
      onGenerateTitle: (BuildContext context) =>
          AppLocalizations.of(context).appTitle,
      localizationsDelegates: const <LocalizationsDelegate<dynamic>>[
        AppLocalizations.delegate,
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.light(),
      home: Consumer<AuthController>(
        builder: (BuildContext context, AuthController auth, _) =>
            auth.isSignedIn
            ? _HomeScreen(recordsFor: widget.recordsFor)
            : const AuthScreen(),
      ),
    );
  }
}

class _HomeScreen extends StatelessWidget {
  const _HomeScreen({this.recordsFor});

  final FarmRecordRepository Function(String token)? recordsFor;

  void _openForm(BuildContext context) {
    final String token = context.read<AuthController>().token!;
    final FarmRecordRepository records =
        recordsFor?.call(token) ?? HttpFarmRecordRepository(token: token);
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => FarmRecordScreen(onSave: records.save),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.appTitle),
        actions: <Widget>[
          IconButton(
            tooltip: l10n.signOut,
            icon: const Icon(Icons.logout),
            onPressed: context.read<AuthController>().signOut,
          ),
        ],
      ),
      body: Center(child: Text(l10n.welcomeMessage)),
      floatingActionButton: FloatingActionButton.extended(
        icon: const Icon(Icons.add),
        label: Text(l10n.addFarmRecord),
        onPressed: () => _openForm(context),
      ),
    );
  }
}
