import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;
import 'package:url_launcher/url_launcher.dart';

import '../auth/auth_repository.dart';

/// This build's number. The server publishes the newest one in /version.json; a higher number shows the pop-up.
const int appVersion = int.fromEnvironment('APP_VERSION', defaultValue: 2);

/// Asks the server for the newest app number and offers the download when this app is older.
Future<void> checkForUpdate(BuildContext context) async {
  try {
    final http.Response r = await http
        .get(Uri.parse('${requireApiBaseUrl()}/version.json?t=${DateTime.now().millisecondsSinceEpoch}'))
        .timeout(const Duration(seconds: 10));
    if (r.statusCode != 200) return;
    final Map<String, dynamic> info = jsonDecode(r.body) as Map<String, dynamic>;
    final int code = (info['versionCode'] as num?)?.toInt() ?? 0;
    final String apk = info['apkUrl'] as String? ?? '';
    if (code <= appVersion || !apk.startsWith('https://') || !context.mounted) return;
    final String notes = (info['notes'] as String?) ?? '';
    await showDialog<void>(
      context: context,
      builder: (BuildContext ctx) => AlertDialog(
        title: const Text('Update available'),
        content: Text('A newer version (${info['versionName'] ?? code}) is ready.${notes.isEmpty ? '' : '\n\n$notes'}'),
        actions: <Widget>[
          TextButton(onPressed: () => Navigator.of(ctx).pop(), child: const Text('Later')),
          FilledButton(
            onPressed: () {
              Navigator.of(ctx).pop();
              launchUrl(Uri.parse(apk), mode: LaunchMode.externalApplication);
            },
            child: const Text('Update'),
          ),
        ],
      ),
    );
  } catch (_) {
    // offline or no update file: the app just opens
  }
}
