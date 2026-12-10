import 'package:flutter/material.dart';

String _label(String key) {
  final String spaced = key.replaceAllMapped(RegExp(r'([a-z])([A-Z])'), (Match m) => '${m[1]} ${m[2]}').replaceAll('_', ' ');
  return spaced.isEmpty ? key : spaced[0].toUpperCase() + spaced.substring(1);
}

/// Shows any decoded JSON as readable cards, so every API answer has a screen.
class JsonView extends StatelessWidget {
  const JsonView(this.data, {super.key});
  final dynamic data;

  @override
  Widget build(BuildContext context) => _node(context, data, 0);

  Widget _node(BuildContext context, dynamic value, int depth) {
    if (value is Map) {
      final List<Widget> rows = <Widget>[];
      value.forEach((dynamic k, dynamic v) {
        if (v is Map || v is List) {
          rows.add(Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text(_label('$k'), style: Theme.of(context).textTheme.titleSmall),
          ));
          rows.add(Padding(padding: const EdgeInsets.only(left: 8), child: _node(context, v, depth + 1)));
        } else {
          rows.add(Padding(
            padding: const EdgeInsets.symmetric(vertical: 2),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: <Widget>[
              SizedBox(width: 130, child: Text(_label('$k'), style: const TextStyle(color: Colors.black54))),
              Expanded(child: Text('${v ?? '-'}')),
            ]),
          ));
        }
      });
      final Widget col = Column(crossAxisAlignment: CrossAxisAlignment.start, children: rows);
      return depth == 0 ? Card(child: Padding(padding: const EdgeInsets.all(12), child: col)) : col;
    }
    if (value is List) {
      if (value.isEmpty) return const Text('Nothing yet.', style: TextStyle(color: Colors.black54));
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          for (final dynamic item in value)
            item is Map
                ? Card(margin: const EdgeInsets.symmetric(vertical: 4), child: Padding(padding: const EdgeInsets.all(10), child: _node(context, item, depth + 1)))
                : Padding(padding: const EdgeInsets.symmetric(vertical: 2), child: Text('• $item')),
        ],
      );
    }
    return Text('$value');
  }
}
