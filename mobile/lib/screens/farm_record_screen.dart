import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../farm/farm_record.dart';
import '../l10n/app_localizations.dart';
import '../widgets/save_cancel_buttons.dart';

/// Form to enter a farm record. [onSave] stores the record; if it throws,
/// the form stays open with the entered values and shows an error.
class FarmRecordScreen extends StatefulWidget {
  const FarmRecordScreen({super.key, required this.onSave});

  final Future<void> Function(FarmRecord record) onSave;

  @override
  State<FarmRecordScreen> createState() => _FarmRecordScreenState();
}

class _FarmRecordScreenState extends State<FarmRecordScreen> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _production = TextEditingController();
  final TextEditingController _land = TextEditingController();
  final TextEditingController _income = TextEditingController();
  final TextEditingController _fertilizers = TextEditingController();
  final TextEditingController _pest = TextEditingController();
  CropType? _crop;
  bool _busy = false;
  bool _failed = false;

  @override
  void dispose() {
    _production.dispose();
    _land.dispose();
    _income.dispose();
    _fertilizers.dispose();
    _pest.dispose();
    super.dispose();
  }

  String _cropName(CropType crop, AppLocalizations l10n) => switch (crop) {
    CropType.wheat => l10n.cropWheat,
    CropType.rice => l10n.cropRice,
    CropType.maize => l10n.cropMaize,
    CropType.soybean => l10n.cropSoybean,
    CropType.potato => l10n.cropPotato,
    CropType.tomato => l10n.cropTomato,
  };

  /// Parses a decimal typed with a point or a comma.
  double? _parse(String? text) =>
      double.tryParse((text ?? '').trim().replaceAll(',', '.'));

  String? _number(String? v, AppLocalizations l10n, {required bool positive}) {
    final double? value = _parse(v);
    if (value == null || !value.isFinite) return l10n.numberRequired;
    if (positive) return value > 0 ? null : l10n.numberPositive;
    return value >= 0 ? null : l10n.numberNotNegative;
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _failed = false;
    });
    final FarmRecord record = FarmRecord(
      crop: _crop!,
      productionKg: _parse(_production.text)!,
      landHectares: _parse(_land.text)!,
      income: _parse(_income.text)!,
      fertilizers: _fertilizers.text.trim(),
      pestOrDisease: _pest.text.trim(),
    );
    try {
      await widget.onSave(record);
    } catch (_) {
      if (mounted) {
        setState(() {
          _busy = false;
          _failed = true;
        });
      }
      return;
    }
    if (mounted) {
      setState(() => _busy = false);
      Navigator.of(context).maybePop();
    }
  }

  Widget _numberField(
    TextEditingController controller,
    String label,
    IconData icon,
    AppLocalizations l10n, {
    required bool positive,
  }) => TextFormField(
    controller: controller,
    enabled: !_busy,
    decoration: InputDecoration(labelText: label, prefixIcon: Icon(icon)),
    keyboardType: const TextInputType.numberWithOptions(decimal: true),
    inputFormatters: <TextInputFormatter>[
      FilteringTextInputFormatter.allow(RegExp(r'[0-9.,]')),
      LengthLimitingTextInputFormatter(15),
    ],
    textInputAction: TextInputAction.next,
    validator: (String? v) => _number(v, l10n, positive: positive),
  );

  Widget _textField(
    TextEditingController controller,
    String label,
    String helper,
    IconData icon,
  ) => TextFormField(
    controller: controller,
    enabled: !_busy,
    decoration: InputDecoration(
      labelText: label,
      helperText: helper,
      helperMaxLines: 2,
      prefixIcon: Icon(icon),
    ),
    maxLines: 3,
    minLines: 1,
    maxLength: 500,
    textCapitalization: TextCapitalization.sentences,
    keyboardType: TextInputType.multiline,
  );

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ThemeData theme = Theme.of(context);
    const SizedBox gap = SizedBox(height: 16);

    return Scaffold(
      appBar: AppBar(title: Text(l10n.farmRecordTitle)),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 520),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    DropdownButtonFormField<CropType>(
                      initialValue: _crop,
                      decoration: InputDecoration(
                        labelText: l10n.cropTypeLabel,
                        prefixIcon: const Icon(Icons.grass),
                      ),
                      items: <DropdownMenuItem<CropType>>[
                        for (final CropType crop in CropType.values)
                          DropdownMenuItem<CropType>(
                            value: crop,
                            child: Text(_cropName(crop, l10n)),
                          ),
                      ],
                      onChanged: _busy
                          ? null
                          : (CropType? v) => setState(() => _crop = v),
                      validator: (CropType? v) =>
                          v == null ? l10n.cropRequired : null,
                    ),
                    gap,
                    _numberField(
                      _production,
                      l10n.productionQuantityLabel,
                      Icons.scale_outlined,
                      l10n,
                      positive: false,
                    ),
                    gap,
                    _numberField(
                      _land,
                      l10n.landSizeLabel,
                      Icons.landscape_outlined,
                      l10n,
                      positive: true,
                    ),
                    gap,
                    _numberField(
                      _income,
                      l10n.incomeLabel,
                      Icons.payments_outlined,
                      l10n,
                      positive: false,
                    ),
                    gap,
                    _textField(
                      _fertilizers,
                      l10n.fertilizersLabel,
                      l10n.fertilizersHelper,
                      Icons.science_outlined,
                    ),
                    gap,
                    _textField(
                      _pest,
                      l10n.pestProblemLabel,
                      l10n.pestProblemHelper,
                      Icons.bug_report_outlined,
                    ),
                    if (_failed) ...<Widget>[
                      gap,
                      Semantics(
                        liveRegion: true,
                        child: Text(
                          l10n.recordSaveFailed,
                          style: TextStyle(color: theme.colorScheme.error),
                        ),
                      ),
                    ],
                    const SizedBox(height: 24),
                    SaveCancelButtons(
                      onSave: _save,
                      onCancel: () => Navigator.of(context).maybePop(),
                      busy: _busy,
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
