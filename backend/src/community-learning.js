import { ValidationError } from './crops.js';
import { normalise } from './knowledge-posts.js';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/**
 * Parses the query: region (village or region name, required), optional crop and problem
 * (a pest, disease or weather issue such as "drought") to find similar records, plus limit and offset paging.
 */
export function parseLearningQuery(query) {
  for (const name of ['region', 'crop', 'problem', 'limit', 'offset']) {
    if (query[name] !== undefined && typeof query[name] !== 'string') {
      throw new ValidationError(`${name} must be a single value`);
    }
  }
  const filter = (name, max) => {
    const value = query[name]?.trim();
    if (!value) return null;
    if (value.length > max) throw new ValidationError(`${name} must be at most ${max} characters`);
    return normalise(value);
  };
  const whole = (name, min, max, fallback) => {
    const raw = query[name];
    if (raw === undefined || raw === '') return fallback;
    const value = /^\d{1,15}$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      throw new ValidationError(`${name} must be an integer from ${min} up to ${max}`);
    }
    return value;
  };
  const region = filter('region', 80);
  if (!region) throw new ValidationError('region is required');
  return {
    region,
    crop: filter('crop', 60),
    problem: filter('problem', 80),
    limit: whole('limit', 1, MAX_LIMIT, DEFAULT_LIMIT),
    offset: whole('offset', 0, Number.MAX_SAFE_INTEGER, 0),
  };
}

/**
 * Finds records from the same village or region that share the crop or a pest, disease or weather problem.
 * With neither crop nor problem given, every record of the region is returned. Best matches first, then newest.
 * Income is left out: it is private to the farmer who recorded it.
 */
export function communityLearning(records, { region, crop, problem, limit, offset }) {
  const matches = [];
  for (const record of records) {
    if (record.region !== region) continue;
    const sameCrop = Boolean(crop) && record.crop === crop;
    const sameProblem = Boolean(problem) && record.problems.some((p) => p.includes(problem));
    if ((crop || problem) && !sameCrop && !sameProblem) continue;
    const shared = { ...record };
    delete shared.income;
    delete shared.ownerId;
    matches.push({ ...shared, matchedOn: [sameCrop && 'crop', sameProblem && 'problem'].filter(Boolean) });
  }
  matches.sort((a, b) => b.matchedOn.length - a.matchedOn.length || b.createdAt.localeCompare(a.createdAt));
  return { total: matches.length, limit, offset, items: matches.slice(offset, offset + limit) };
}
