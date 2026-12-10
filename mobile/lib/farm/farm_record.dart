/// Crops a farm record can be about. The keys match the crops the API knows.
enum CropType { wheat, rice, maize, soybean, potato, tomato }

/// One entry in a farmer's record of a season on a plot of land.
class FarmRecord {
  const FarmRecord({
    required this.crop,
    required this.productionKg,
    required this.landHectares,
    required this.income,
    this.fertilizers = '',
    this.pestOrDisease = '',
  });

  final CropType crop;
  final double productionKg;
  final double landHectares;
  final double income;
  final String fertilizers;
  final String pestOrDisease;

  /// The body of `POST /api/v1/farm-records`; comma separated text becomes lists.
  Map<String, Object> toJson() => <String, Object>{
    'crop': crop.name,
    'productionQuantity': productionKg,
    'productionUnit': 'kg',
    'landSize': landHectares,
    'landUnit': 'hectare',
    'income': income,
    'fertilizers': _items(fertilizers),
    'problems': _items(pestOrDisease),
  };

  static List<String> _items(String text) => text
      .split(',')
      .map((String item) => item.trim())
      .where((String item) => item.isNotEmpty)
      .toList();
}
