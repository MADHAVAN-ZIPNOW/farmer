import { CROPS, ValidationError, estimateHarvest } from './crops.js';
import { normalise } from './knowledge-posts.js';

const TOP_PROBLEMS = 3;

/** Indian cropping seasons: the months each one covers, the crops sown in it and the actions a farmer takes. */
export const SEASONS = Object.freeze({
  kharif: {
    months: [6, 7, 8, 9, 10],
    crops: ['rice', 'maize', 'soybean'],
    actions: [
      'Sow or transplant once the monsoon rains are established and the soil is well moist.',
      'Keep drainage channels open so heavy rain does not waterlog the field.',
      'Scout weekly for pests and fungal disease, which spread fast in humid weather.',
    ],
  },
  rabi: {
    months: [11, 12, 1, 2, 3],
    crops: ['wheat', 'potato'],
    actions: [
      'Sow while the soil is cool and after the monsoon moisture has dried out of the seedbed.',
      'Plan irrigation at the critical growth stages because rainfall is scarce.',
      'Protect seedlings and tubers from frost on cold nights.',
    ],
  },
  zaid: {
    months: [4, 5],
    crops: ['tomato', 'maize'],
    actions: [
      'Irrigate in the early morning or evening to cut evaporation in the heat.',
      'Mulch the soil to hold moisture and keep roots cool.',
      'Use shade nets or schedule field work outside the hottest hours.',
    ],
  },
});

/** Parses the query: region (required), date as YYYY-MM-DD (required) and an optional season, else derived from the date. */
export function parsePlanQuery(query) {
  for (const name of ['region', 'date', 'season']) {
    if (query[name] !== undefined && typeof query[name] !== 'string') {
      throw new ValidationError(`${name} must be a single value`);
    }
  }
  const region = query.region?.trim();
  if (!region) throw new ValidationError('region is required');
  if (region.length > 80) throw new ValidationError('region must be at most 80 characters');
  const date = query.date?.trim();
  if (!date) throw new ValidationError('date is required');
  estimateHarvest('wheat', date); // reuses the strict YYYY-MM-DD calendar check
  const derived = Object.keys(SEASONS).find((s) => SEASONS[s].months.includes(Number(date.slice(5, 7))));
  const season = query.season?.trim().toLowerCase() || derived;
  if (!Object.hasOwn(SEASONS, season)) {
    throw new ValidationError(`season must be one of: ${Object.keys(SEASONS).join(', ')}`);
  }
  return { region: normalise(region), date, season };
}

/**
 * Builds the crop plan for a region, date and season: the crops suited to the season with the harvest date
 * if sown on that date, their weekly water need, the season's farming actions, and the problems
 * farmers of the region have recorded for each crop (counts only, no individual records).
 */
export function weatherPlan(records, { region, date, season }) {
  const { crops, actions } = SEASONS[season];
  const items = crops.map((name) => {
    const counts = new Map();
    for (const record of records) {
      if (record.region !== region || record.crop !== name) continue;
      for (const problem of record.problems) counts.set(problem, (counts.get(problem) ?? 0) + 1);
    }
    const reportedProblems = [...counts]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, TOP_PROBLEMS)
      .map(([problem, reports]) => ({ problem, reports }));
    const { daysToMaturity, harvestDate } = estimateHarvest(name, date);
    return { crop: name, weeklyWaterMm: CROPS[name].weeklyWaterMm, daysToMaturity, harvestDate, reportedProblems };
  });
  return { region, date, season, crops: items, actions: [...actions] };
}
