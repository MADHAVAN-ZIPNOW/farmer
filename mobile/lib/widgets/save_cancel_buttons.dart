import 'package:flutter/material.dart';

import '../l10n/app_localizations.dart';

/// The "Cancel" and "Save" button pair shown at the bottom of edit forms.
///
/// While [busy] both buttons are disabled and Save shows a progress
/// indicator, so a form cannot be submitted twice or abandoned half-way.
/// Passing a null [onSave] disables Save only (for example while the form
/// has no changes).
class SaveCancelButtons extends StatelessWidget {
  const SaveCancelButtons({
    super.key,
    required this.onSave,
    required this.onCancel,
    this.busy = false,
  });

  final VoidCallback? onSave;
  final VoidCallback onCancel;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return Wrap(
      alignment: WrapAlignment.end,
      spacing: 12,
      runSpacing: 8,
      children: <Widget>[
        OutlinedButton(
          onPressed: busy ? null : onCancel,
          child: Text(l10n.cancel),
        ),
        FilledButton(
          onPressed: busy ? null : onSave,
          child: busy
              ? Semantics(
                  label: l10n.save,
                  child: const SizedBox(
                    height: 20,
                    width: 20,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  ),
                )
              : Text(l10n.save),
        ),
      ],
    );
  }
}
