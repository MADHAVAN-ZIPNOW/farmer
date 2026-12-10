const DAY_MS = 86_400_000;
const HEAT_THRESHOLD_C = 25;
const HEAT_EXTRA_PER_DEGREE = 0.03;
const SQUARE_METRES_PER_HECTARE = 10_000;

/** Days from planting to harvest and typical weekly water need (mm) per crop. */
export const CROPS = Object.freeze({
  wheat: { daysToMaturity: 120, weeklyWaterMm: 25 },
  rice: { daysToMaturity: 120, weeklyWaterMm: 50 },
  maize: { daysToMaturity: 100, weeklyWaterMm: 35 },
  soybean: { daysToMaturity: 100, weeklyWaterMm: 30 },
  potato: { daysToMaturity: 90, weeklyWaterMm: 30 },
  tomato: { daysToMaturity: 80, weeklyWaterMm: 30 },
});

export class ValidationError extends Error {}

function cropFor(name) {
  const key = typeof name === 'string' ? name.trim().toLowerCase() : '';
  if (!Object.hasOwn(CROPS, key)) {
    throw new ValidationError(`crop must be one of: ${Object.keys(CROPS).join(', ')}`);
  }
  return { key, ...CROPS[key] };
}

function numberInRange(name, value, min, max, exclusiveMin = false) {
  const tooLow = exclusiveMin ? value <= min : value < min;
  if (typeof value !== 'number' || !Number.isFinite(value) || tooLow || value > max) {
    throw new ValidationError(`${name} must be a number ${exclusiveMin ? 'greater than' : 'from'} ${min} up to ${max}`);
  }
  return value;
}

/** Estimates the harvest date for a crop planted on an ISO date (YYYY-MM-DD). */
export function estimateHarvest(crop, plantingDate) {
  const { key, daysToMaturity } = cropFor(crop);
  const valid = typeof plantingDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(plantingDate)
    && !Number.isNaN(Date.parse(plantingDate))
    && new Date(plantingDate).toISOString().slice(0, 10) === plantingDate;
  if (!valid) throw new ValidationError('plantingDate must be a valid date in YYYY-MM-DD format');
  const harvest = new Date(Date.parse(plantingDate) + daysToMaturity * DAY_MS);
  return { crop: key, plantingDate, daysToMaturity, harvestDate: harvest.toISOString().slice(0, 10) };
}

/**
 * Weekly irrigation need for a field: the crop's weekly water demand, raised 3% for every
 * degree above 25 °C, minus the rain that fell in the last 7 days. 1 mm over 1 m² is 1 litre.
 */
export function irrigationAdvice({ crop, areaHectares, rainfallMm7d, avgTempC }) {
  const { key, weeklyWaterMm } = cropFor(crop);
  numberInRange('areaHectares', areaHectares, 0, 100_000, true);
  numberInRange('rainfallMm7d', rainfallMm7d, 0, 2000);
  numberInRange('avgTempC', avgTempC, -60, 60);

  const heatFactor = 1 + HEAT_EXTRA_PER_DEGREE * Math.max(0, avgTempC - HEAT_THRESHOLD_C);
  const demandMm = weeklyWaterMm * heatFactor;
  const deficitMm = Math.max(0, demandMm - rainfallMm7d);
  return {
    crop: key,
    demandMm: Math.round(demandMm * 10) / 10,
    deficitMm: Math.round(deficitMm * 10) / 10,
    litres: Math.round(deficitMm * areaHectares * SQUARE_METRES_PER_HECTARE),
    irrigate: deficitMm > 0,
  };
}
