import { randomUUID } from 'node:crypto';
import { ValidationError } from './crops.js';
import { normalise, text } from './knowledge-posts.js';

export const ENTRY_TYPES = Object.freeze(['struggle', 'practice', 'lesson']);
const MIN_YEAR = 1900;
const MAX_ENTRIES = 10_000;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

function checkType(value) {
  if (!ENTRY_TYPES.includes(value)) {
    throw new ValidationError(`type must be one of: ${ENTRY_TYPES.join(', ')}`);
  }
  return value;
}

/** Parses a whole-number string or number within a range; returns null when absent. */
function integer(raw, name, min, max, fallback = null) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const value = typeof raw === 'number' ? raw : (typeof raw === 'string' && /^\d{1,15}$/.test(raw) ? Number(raw) : NaN);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new ValidationError(`${name} must be an integer from ${min} up to ${max}`);
  }
  return value;
}

/** Validates the body of POST /api/v1/family-history and returns the fields to store. */
export function parseNewEntry(body, now = new Date()) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('Request body must be a JSON object');
  }
  const crop = text(body, 'crop', 60, false);
  const rememberedBy = text(body, 'rememberedBy', 80, false);
  return {
    type: checkType((text(body, 'type', 20) ?? '').toLowerCase()),
    title: text(body, 'title', 120),
    description: text(body, 'description', 4000),
    crop: crop && normalise(crop),
    year: integer(body.year, 'year', MIN_YEAR, now.getUTCFullYear()),
    rememberedBy,
  };
}

/** Parses the list query: type, crop and year filters plus limit and offset paging. */
export function parseListQuery(query, now = new Date()) {
  const one = (name) => {
    const value = query[name];
    if (value === undefined || value === '') return null;
    if (typeof value !== 'string') throw new ValidationError(`${name} must be a single value`);
    return normalise(value.trim());
  };
  const single = (name) => {
    if (query[name] !== undefined && typeof query[name] !== 'string') {
      throw new ValidationError(`${name} must be a single value`);
    }
    return query[name];
  };
  const type = one('type');
  if (type) checkType(type);
  return {
    type,
    crop: one('crop'),
    year: integer(single('year'), 'year', MIN_YEAR, now.getUTCFullYear()),
    limit: integer(single('limit'), 'limit', 1, MAX_LIMIT, DEFAULT_LIMIT),
    offset: integer(single('offset'), 'offset', 0, Number.MAX_SAFE_INTEGER, 0),
  };
}

/** In-memory store of family history entries, newest first. Replace with a database-backed store exposing add() and list(). */
export function createFamilyHistoryStore(now = () => new Date()) {
  const entries = [];
  return {
    add(fields) {
      const entry = { id: randomUUID(), ...fields, createdAt: now().toISOString() };
      entries.unshift(entry);
      if (entries.length > MAX_ENTRIES) entries.pop();
      return entry;
    },
    list({ type, crop, year, limit, offset }) {
      const matches = entries.filter((e) => (!type || e.type === type)
        && (!crop || e.crop === crop) && (year === null || e.year === year));
      return { total: matches.length, limit, offset, items: matches.slice(offset, offset + limit) };
    },
  };
}
