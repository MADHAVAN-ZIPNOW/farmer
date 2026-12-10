import 'package:flutter/material.dart';

import '../api/farmer_api.dart';
import '../farm/farm_record.dart';
import '../widgets/json_view.dart';
import 'farm_record_screen.dart';

const List<String> kCrops = <String>['wheat', 'rice', 'maize', 'soybean', 'potato', 'tomato'];

String _today() => DateTime.now().toIso8601String().substring(0, 10);

/// One input of a form: a text box, a number box or a pick-list.
class FieldSpec {
  const FieldSpec(this.name, this.label, {this.options, this.number = false, this.required = false, this.initial = '', this.lines = 1});
  final String name;
  final String label;
  final List<String>? options;
  final bool number;
  final bool required;
  final String initial;
  final int lines;
}

/// Builds the input widgets for [fields] and keeps their values.
class FieldSet {
  FieldSet(this.fields) {
    for (final FieldSpec f in fields) {
      if (f.options != null) {
        picked[f.name] = f.initial.isNotEmpty ? f.initial : (f.required ? f.options!.first : '');
      } else {
        controllers[f.name] = TextEditingController(text: f.initial);
      }
    }
  }
  final List<FieldSpec> fields;
  final Map<String, TextEditingController> controllers = <String, TextEditingController>{};
  final Map<String, String> picked = <String, String>{};

  void dispose() {
    for (final TextEditingController c in controllers.values) {
      c.dispose();
    }
  }

  String value(String name) => (controllers[name]?.text ?? picked[name] ?? '').trim();

  /// Returns the first problem with the input, or null when it is fine.
  String? check() {
    for (final FieldSpec f in fields) {
      final String v = value(f.name);
      if (f.required && v.isEmpty) return '${f.label} is required';
      if (f.number && v.isNotEmpty && double.tryParse(v.replaceAll(',', '.')) == null) return '${f.label} must be a number';
    }
    return null;
  }

  Map<String, String> asQuery() => <String, String>{for (final FieldSpec f in fields) f.name: value(f.name)};

  Map<String, Object?> asBody() => <String, Object?>{
    for (final FieldSpec f in fields)
      if (value(f.name).isNotEmpty) f.name: f.number ? double.parse(value(f.name).replaceAll(',', '.')) : value(f.name),
  };

  List<Widget> widgets(void Function(void Function()) setState) => <Widget>[
    for (final FieldSpec f in fields)
      Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: f.options != null
            ? DropdownButtonFormField<String>(
                initialValue: picked[f.name]!.isEmpty ? null : picked[f.name],
                decoration: InputDecoration(labelText: f.label, border: const OutlineInputBorder()),
                items: <DropdownMenuItem<String>>[
                  for (final String o in f.options!) DropdownMenuItem<String>(value: o, child: Text(o)),
                ],
                onChanged: (String? v) => setState(() => picked[f.name] = v ?? ''),
              )
            : TextField(
                controller: controllers[f.name],
                minLines: f.lines,
                maxLines: f.lines,
                keyboardType: f.number ? const TextInputType.numberWithOptions(decimal: true) : TextInputType.text,
                decoration: InputDecoration(labelText: f.label, border: const OutlineInputBorder()),
              ),
      ),
  ];
}

void _toast(BuildContext context, String text) =>
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

/// A form that runs a request and shows the answer underneath.
class QueryForm extends StatefulWidget {
  const QueryForm({super.key, required this.intro, required this.fields, required this.button, required this.run, this.autoRun = false});
  final String intro;
  final List<FieldSpec> fields;
  final String button;
  final Future<dynamic> Function(FieldSet values) run;
  final bool autoRun;

  @override
  State<QueryForm> createState() => _QueryFormState();
}

class _QueryFormState extends State<QueryForm> {
  late final FieldSet _set = FieldSet(widget.fields);
  dynamic _result;
  String? _error;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    if (widget.autoRun) WidgetsBinding.instance.addPostFrameCallback((_) => _submit());
  }

  @override
  void dispose() {
    _set.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final String? problem = _set.check();
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final dynamic r = await widget.run(_set);
      if (mounted) setState(() => _result = r);
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(16),
    children: <Widget>[
      Text(widget.intro, style: const TextStyle(color: Colors.black54)),
      const SizedBox(height: 12),
      ..._set.widgets(setState),
      FilledButton(onPressed: _busy ? null : _submit, child: Text(_busy ? 'Please wait...' : widget.button)),
      if (_error != null) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_error!, style: const TextStyle(color: Colors.red))),
      if (_result != null) Padding(padding: const EdgeInsets.only(top: 12), child: JsonView(_result)),
    ],
  );
}

/// Weather plan, irrigation and harvest in one tab.
class PlanScreen extends StatelessWidget {
  const PlanScreen({super.key, required this.api});
  final FarmerApi api;

  @override
  Widget build(BuildContext context) => DefaultTabController(
    length: 3,
    child: Column(children: <Widget>[
      const TabBar(tabs: <Tab>[Tab(text: 'Weather plan'), Tab(text: 'Irrigation'), Tab(text: 'Harvest date')]),
      Expanded(
        child: TabBarView(children: <Widget>[
          QueryForm(
            intro: 'Which crops suit your region and season, what to do and what to watch for.',
            fields: <FieldSpec>[
              const FieldSpec('region', 'Region (for example punjab)', required: true, initial: 'punjab'),
              FieldSpec('date', 'Date (YYYY-MM-DD)', required: true, initial: _today()),
            ],
            button: 'Get weather plan',
            run: (FieldSet v) => api.get('/api/v1/weather-plans', v.asQuery()),
          ),
          QueryForm(
            intro: 'How much water your field needs this week.',
            fields: const <FieldSpec>[
              FieldSpec('crop', 'Crop', options: kCrops, required: true),
              FieldSpec('areaHectares', 'Area (hectares)', number: true, required: true, initial: '1'),
              FieldSpec('rainfallMm7d', 'Rain in the last 7 days (mm)', number: true, required: true, initial: '0'),
              FieldSpec('avgTempC', 'Average temperature (°C)', number: true, required: true, initial: '28'),
            ],
            button: 'Get irrigation advice',
            run: (FieldSet v) => api.post('/api/irrigation/advice', v.asBody()),
          ),
          QueryForm(
            intro: 'When your crop will be ready to harvest.',
            fields: <FieldSpec>[
              const FieldSpec('crop', 'Crop', options: kCrops, required: true),
              FieldSpec('plantingDate', 'Planting date (YYYY-MM-DD)', required: true, initial: _today()),
            ],
            button: 'Estimate harvest',
            run: (FieldSet v) => api.post('/api/harvest/estimate', v.asBody()),
          ),
        ]),
      ),
    ]),
  );
}

/// A list loaded from the API with an add button and optional delete.
class ListTab extends StatefulWidget {
  const ListTab({super.key, required this.api, required this.path, required this.title, required this.addLabel, required this.fields, required this.line, this.query, this.onAdd, this.deletePath});
  final FarmerApi api;
  final String path;
  final String title;
  final String addLabel;
  final List<FieldSpec> fields;
  final Widget Function(Map<String, dynamic> item) line;
  final Map<String, String>? query;
  final Future<bool> Function(BuildContext context)? onAdd;
  final String Function(Map<String, dynamic> item)? deletePath;

  @override
  State<ListTab> createState() => _ListTabState();
}

class _ListTabState extends State<ListTab> {
  List<Map<String, dynamic>> _items = <Map<String, dynamic>>[];
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final dynamic data = await widget.api.get(widget.path, widget.query);
      final dynamic raw = data is Map ? data['items'] : data;
      if (mounted) {
        setState(() {
          _items = <Map<String, dynamic>>[for (final dynamic i in (raw as List? ?? <dynamic>[])) if (i is Map) Map<String, dynamic>.from(i)];
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _add() async {
    bool added = false;
    if (widget.onAdd != null) {
      added = await widget.onAdd!(context);
    } else {
      added = await showDialog<bool>(context: context, builder: (BuildContext c) => _AddDialog(api: widget.api, path: widget.path, title: widget.addLabel, fields: widget.fields)) ?? false;
    }
    if (added) await _load();
  }

  Future<void> _delete(Map<String, dynamic> item) async {
    try {
      await widget.api.delete(widget.deletePath!(item));
      await _load();
    } catch (e) {
      if (mounted) _toast(context, '$e');
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: Colors.transparent,
    floatingActionButton: FloatingActionButton.extended(onPressed: _add, icon: const Icon(Icons.add), label: Text(widget.addLabel)),
    body: RefreshIndicator(
      onRefresh: _load,
      child: _loading && _items.isEmpty
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
              children: <Widget>[
                if (_error != null) Text(_error!, style: const TextStyle(color: Colors.red)),
                if (_error == null && _items.isEmpty) Text('No ${widget.title} yet. Tap "${widget.addLabel}" to add the first one.', style: const TextStyle(color: Colors.black54)),
                for (final Map<String, dynamic> item in _items)
                  Card(
                    child: ListTile(
                      title: widget.line(item),
                      trailing: widget.deletePath == null ? null : IconButton(tooltip: 'Delete', icon: const Icon(Icons.delete_outline), onPressed: () => _delete(item)),
                    ),
                  ),
              ],
            ),
    ),
  );
}

class _AddDialog extends StatefulWidget {
  const _AddDialog({required this.api, required this.path, required this.title, required this.fields});
  final FarmerApi api;
  final String path;
  final String title;
  final List<FieldSpec> fields;

  @override
  State<_AddDialog> createState() => _AddDialogState();
}

class _AddDialogState extends State<_AddDialog> {
  late final FieldSet _set = FieldSet(widget.fields);
  String? _error;
  bool _busy = false;

  @override
  void dispose() {
    _set.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final String? problem = _set.check();
    if (problem != null) {
      setState(() => _error = problem);
      return;
    }
    setState(() => _busy = true);
    try {
      await widget.api.post(widget.path, _set.asBody());
      if (mounted) Navigator.of(context).pop(true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = '$e';
          _busy = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(widget.title),
    content: SizedBox(
      width: 420,
      child: SingleChildScrollView(
        child: Column(mainAxisSize: MainAxisSize.min, children: <Widget>[
          ..._set.widgets(setState),
          if (_error != null) Text(_error!, style: const TextStyle(color: Colors.red)),
        ]),
      ),
    ),
    actions: <Widget>[
      TextButton(onPressed: _busy ? null : () => Navigator.of(context).pop(false), child: const Text('Cancel')),
      FilledButton(onPressed: _busy ? null : _save, child: Text(_busy ? 'Saving...' : 'Save')),
    ],
  );
}

Widget _titleLines(String title, List<String> lines) => Column(
  crossAxisAlignment: CrossAxisAlignment.start,
  children: <Widget>[
    Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
    for (final String l in lines) if (l.isNotEmpty) Text(l, style: const TextStyle(color: Colors.black54, fontSize: 13)),
  ],
);

/// The farmer's own farm records: list, add and delete.
class RecordsScreen extends StatelessWidget {
  const RecordsScreen({super.key, required this.api});
  final FarmerApi api;

  @override
  Widget build(BuildContext context) => ListTab(
    key: UniqueKey(),
    api: api,
    path: '/api/v1/farm-records',
    title: 'farm records',
    addLabel: 'Add farm record',
    fields: const <FieldSpec>[],
    deletePath: (Map<String, dynamic> i) => '/api/v1/farm-records/${i['id']}',
    onAdd: (BuildContext c) async {
      bool saved = false;
      await Navigator.of(c).push(MaterialPageRoute<void>(
        builder: (_) => FarmRecordScreen(onSave: (FarmRecord r) async {
          await api.post('/api/v1/farm-records', r.toJson());
          saved = true;
        }),
      ));
      return saved;
    },
    line: (Map<String, dynamic> i) => _titleLines(
      '${i['crop'] ?? 'Crop'} · ${i['productionQuantity'] ?? '-'} ${i['productionUnit'] ?? ''}',
      <String>[
        'Land: ${i['landSize'] ?? '-'} ${i['landUnit'] ?? ''}   Income: ${i['income'] ?? '-'}',
        if ((i['problems'] as List?)?.isNotEmpty ?? false) 'Problems: ${(i['problems'] as List).join(', ')}',
      ],
    ),
  );
}

/// Community knowledge posts (cheaper alternatives to fertilizer and pesticide).
class KnowledgeScreen extends StatelessWidget {
  const KnowledgeScreen({super.key, required this.api});
  final FarmerApi api;

  @override
  Widget build(BuildContext context) => DefaultTabController(
    length: 2,
    child: Column(children: <Widget>[
      const TabBar(tabs: <Tab>[Tab(text: 'Knowledge posts'), Tab(text: 'Community learning')]),
      Expanded(
        child: TabBarView(children: <Widget>[
          ListTab(
            api: api,
            path: '/api/v1/knowledge-posts',
            title: 'posts',
            addLabel: 'Share a tip',
            fields: const <FieldSpec>[
              FieldSpec('title', 'Title', required: true),
              FieldSpec('problem', 'Problem (for example aphids)', required: true),
              FieldSpec('replaces', 'Replaces', options: <String>['fertilizer', 'pesticide'], required: true),
              FieldSpec('crop', 'Crop (optional)'),
              FieldSpec('description', 'What worked', required: true, lines: 4),
            ],
            line: (Map<String, dynamic> i) => _titleLines('${i['title'] ?? ''}', <String>[
              'Problem: ${i['problem'] ?? ''} · replaces ${i['replaces'] ?? ''}${i['crop'] != null ? ' · ${i['crop']}' : ''}',
              '${i['description'] ?? ''}',
            ]),
          ),
          QueryForm(
            intro: 'What other farmers learned. Leave the boxes empty to see everything.',
            autoRun: true,
            fields: const <FieldSpec>[
              FieldSpec('region', 'Region (optional)'),
              FieldSpec('crop', 'Crop (optional)'),
              FieldSpec('problem', 'Problem (optional)'),
            ],
            button: 'Show learning',
            run: (FieldSet v) => api.get('/api/v1/community/learning', v.asQuery()),
          ),
        ]),
      ),
    ]),
  );
}

/// Family farming history: struggles, practices and lessons.
class FamilyScreen extends StatelessWidget {
  const FamilyScreen({super.key, required this.api});
  final FarmerApi api;

  @override
  Widget build(BuildContext context) => DefaultTabController(
    length: 2,
    child: Column(children: <Widget>[
      const TabBar(tabs: <Tab>[Tab(text: 'Family history'), Tab(text: 'Research')]),
      Expanded(
        child: TabBarView(children: <Widget>[
          ListTab(
            api: api,
            path: '/api/v1/family-history',
            title: 'family stories',
            addLabel: 'Add a memory',
            fields: const <FieldSpec>[
              FieldSpec('type', 'Type', options: <String>['struggle', 'practice', 'lesson'], required: true),
              FieldSpec('title', 'Title', required: true),
              FieldSpec('description', 'The story', required: true, lines: 4),
              FieldSpec('crop', 'Crop (optional)'),
              FieldSpec('year', 'Year (optional)', number: true),
              FieldSpec('rememberedBy', 'Remembered by (optional)'),
            ],
            line: (Map<String, dynamic> i) => _titleLines('${i['title'] ?? ''}', <String>[
              '${i['type'] ?? ''}${i['year'] != null ? ' · ${i['year']}' : ''}${i['crop'] != null ? ' · ${i['crop']}' : ''}${i['rememberedBy'] != null ? ' · ${i['rememberedBy']}' : ''}',
              '${i['description'] ?? ''}',
            ]),
          ),
          QueryForm(
            intro: 'Totals across all farmers (no names). Leave the boxes empty to see everything.',
            autoRun: true,
            fields: const <FieldSpec>[FieldSpec('crop', 'Crop (optional)'), FieldSpec('region', 'Region (optional)')],
            button: 'Show research summary',
            run: (FieldSet v) => api.get('/api/v1/research/aggregates', v.asQuery()),
          ),
        ]),
      ),
    ]),
  );
}
