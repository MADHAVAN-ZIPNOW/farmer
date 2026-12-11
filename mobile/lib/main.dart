import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'package:provider/provider.dart';

import 'auth/auth_controller.dart';
import 'auth/auth_repository.dart';
import 'api/farmer_api.dart';
import 'farm/farm_record_repository.dart';
import 'l10n/app_localizations.dart';
import 'screens/auth_screen.dart';
import 'screens/feature_screens.dart';
import 'theme/app_theme.dart';
import 'update/update_check.dart';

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

class _HomeScreen extends StatefulWidget {
  const _HomeScreen({this.recordsFor});

  final FarmRecordRepository Function(String token)? recordsFor;

  @override
  State<_HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<_HomeScreen> {
  int _tab = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => checkForUpdate(context));
  }

  static const List<String> _titles = <String>['Home', 'My farm records', 'Plan and advice', 'Learn from farmers', 'Family and research'];

  Widget _home(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    Widget card(IconData icon, String title, String text, int tab) => Card(
      child: ListTile(
        leading: Icon(icon, size: 32),
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
        subtitle: Text(text),
        trailing: const Icon(Icons.chevron_right),
        onTap: () => setState(() => _tab = tab),
      ),
    );
    return ListView(
      padding: const EdgeInsets.all(16),
      children: <Widget>[
        Text(l10n.welcomeMessage, style: Theme.of(context).textTheme.titleMedium),
        const SizedBox(height: 12),
        card(Icons.agriculture, 'My farm records', 'Keep track of crops, harvest, land and income.', 1),
        card(Icons.wb_sunny_outlined, 'Plan and advice', 'Weather plan, how much to irrigate, when to harvest.', 2),
        card(Icons.groups_outlined, 'Learn from farmers', 'Share and read cheaper ways to fight pests and feed crops.', 3),
        card(Icons.history_edu, 'Family and research', 'Write down family farming memories and see community totals.', 4),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final FarmerApi api = FarmerApi(token: context.read<AuthController>().token);
    final List<Widget> pages = <Widget>[
      _home(context),
      RecordsScreen(api: api),
      PlanScreen(api: api),
      KnowledgeScreen(api: api),
      FamilyScreen(api: api),
    ];
    return Scaffold(
      appBar: AppBar(
        title: Text(_tab == 0 ? l10n.appTitle : _titles[_tab]),
        actions: <Widget>[
          IconButton(
            tooltip: l10n.signOut,
            icon: const Icon(Icons.logout),
            onPressed: context.read<AuthController>().signOut,
          ),
        ],
      ),
      body: Center(
        child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 720), child: pages[_tab]),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: (int i) => setState(() => _tab = i),
        destinations: const <NavigationDestination>[
          NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Home'),
          NavigationDestination(icon: Icon(Icons.agriculture_outlined), selectedIcon: Icon(Icons.agriculture), label: 'Farm'),
          NavigationDestination(icon: Icon(Icons.wb_sunny_outlined), selectedIcon: Icon(Icons.wb_sunny), label: 'Plan'),
          NavigationDestination(icon: Icon(Icons.groups_outlined), selectedIcon: Icon(Icons.groups), label: 'Learn'),
          NavigationDestination(icon: Icon(Icons.history_edu_outlined), selectedIcon: Icon(Icons.history_edu), label: 'Family'),
        ],
      ),
    );
  }
}
