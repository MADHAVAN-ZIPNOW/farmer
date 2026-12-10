import { ValidationError } from './crops.js';
import { normalise } from './knowledge-posts.js';

const KG_PER_UNIT = Object.freeze({ kg: 1, quintal: 100, tonne: 1000 });
const HECTARES_PER_UNIT = Object.freeze({ hectare: 1, acre: 0.40468564224 });
const UNSPECIFIED_REGION = 'unspecified';
const DEFAULT_TOP = 5;
const MAX_TOP = 20;

/** Parses the query: optional crop and region filters and how many fertilizers and problems to list per group. */
export function parseAggregateQuery(query) {
  for (const name of ['crop', 'region', 'top']) {
    if (query[name] !== undefined && typeof query[name] !== 'string') {
      throw new ValidationError(`${name} must be a single value`);
    }
  }
  let top = DEFAULT_TOP;
  if (query.top !== undefined && query.top !== '') {
    top = /^\d{1,3}$/.test(query.top) ? Number(query.top) : NaN;
    if (!(top >= 1 && top <= MAX_TOP)) throw new ValidationError(`top must be an integer from 1 up to ${MAX_TOP}`);
  }
  const filter = (value) => (value ? normalise(value.trim()) : null);
  return { crop: filter(query.crop), region: filter(query.region), top };
}

const round = (value) => Math.round(value * 100) / 100;

/** Counts how many records mention each name and returns the most common first, ties broken alphabetically. */
function commonNames(lists, total, top) {
  const counts = new Map();
  for (const names of lists) for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, top)
    .map(([name, records]) => ({ name, records, share: round(records / total) }));
}

/**
 * Summarises farm records per region and crop: yield per hectare (kg), income per hectare,
 * and the most common fertilizers and pest or disease problems. Returns groups only, never individual records.
 */
export function aggregateRecords(records, { crop, region, top }) {
  const groups = new Map();
  for (const record of records) {
    const recordRegion = record.region ?? UNSPECIFIED_REGION;
    if ((crop && record.crop !== crop) || (region && recordRegion !== region)) continue;
    const key = `${recordRegion}\u0000${record.crop}`;
    if (!groups.has(key)) groups.set(key, { region: recordRegion, crop: record.crop, records: [] });
    groups.get(key).records.push(record);
  }
  const items = [...groups.values()].map(({ region: r, crop: c, records: rs }) => {
    let kg = 0;
    let hectares = 0;
    let income = 0;
    for (const rec of rs) {
      kg += rec.productionQuantity * KG_PER_UNIT[rec.productionUnit];
      hectares += rec.landSize * HECTARES_PER_UNIT[rec.landUnit];
      income += rec.income;
    }
    return {
      region: r,
      crop: c,
      recordCount: rs.length,
      totalLandHectares: round(hectares),
      productivityKgPerHectare: round(kg / hectares),
      incomePerHectare: round(income / hectares),
      fertilizers: commonNames(rs.map((x) => x.fertilizers), rs.length, top),
      problems: commonNames(rs.map((x) => x.problems), rs.length, top),
    };
  });
  items.sort((a, b) => a.region.localeCompare(b.region) || a.crop.localeCompare(b.crop));
  return { totalRecords: items.reduce((n, g) => n + g.recordCount, 0), groups: items.length, items };
}
