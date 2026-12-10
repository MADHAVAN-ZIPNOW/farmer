import { randomUUID } from 'node:crypto';
import { ValidationError } from './crops.js';
import { normalise, text } from './knowledge-posts.js';

export const QUANTITY_UNITS = Object.freeze(['kg', 'quintal', 'tonne']);
export const LAND_UNITS = Object.freeze(['acre', 'hectare']);
const MAX_RECORDS = 10_000;
const MAX_LIST_ITEMS = 20;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;
const MAX_AMOUNT = 1_000_000_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class NotFoundError extends Error {}
export class ForbiddenError extends Error {}

function amount(body, name, allowZero) {
  const value = body[name];
  const min = allowZero ? 0 : Number.MIN_VALUE;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > MAX_AMOUNT) {
    throw new ValidationError(`${name} must be a number ${allowZero ? 'from 0' : 'above 0'} up to ${MAX_AMOUNT}`);
  }
  return value;
}

function unit(body, name, allowed) {
  const value = (text(body, name, 20) ?? '').toLowerCase();
  if (!allowed.includes(value)) throw new ValidationError(`${name} must be one of: ${allowed.join(', ')}`);
  return value;
}

/** Region the farm is in; optional so older records stay valid. Stored normalised, or null when not given. */
function optionalRegion(body) {
  const value = text(body, 'region', 80, false);
  return value === null ? null : normalise(value);
}

/** Reads an optional list of short strings (fertilizers used, pest or disease problems). */
function list(body, name) {
  const value = body[name];
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_LIST_ITEMS) {
    throw new ValidationError(`${name} must be an array of at most ${MAX_LIST_ITEMS} items`);
  }
  const items = value.map((item) => normalise(text({ [name]: item }, name, 80)));
  return [...new Set(items)];
}

/** Validates the body of POST and PUT /api/v1/farm-records and returns the fields to store. */
export function parseRecord(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('Request body must be a JSON object');
  }
  return {
    crop: normalise(text(body, 'crop', 60)),
    region: optionalRegion(body),
    productionQuantity: amount(body, 'productionQuantity', true),
    productionUnit: unit(body, 'productionUnit', QUANTITY_UNITS),
    landSize: amount(body, 'landSize', false),
    landUnit: unit(body, 'landUnit', LAND_UNITS),
    income: amount(body, 'income', true),
    fertilizers: list(body, 'fertilizers'),
    problems: list(body, 'problems'),
    notes: text(body, 'notes', 2000, false),
  };
}

/** Parses the list query: crop filter plus limit and offset paging. */
export function parseListQuery(query) {
  for (const name of ['crop', 'limit', 'offset']) {
    if (query[name] !== undefined && typeof query[name] !== 'string') {
      throw new ValidationError(`${name} must be a single value`);
    }
  }
  const whole = (name, min, max, fallback) => {
    const raw = query[name];
    if (raw === undefined || raw === '') return fallback;
    const value = /^\d{1,15}$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      throw new ValidationError(`${name} must be an integer from ${min} up to ${max}`);
    }
    return value;
  };
  return {
    crop: query.crop ? normalise(query.crop.trim()) : null,
    limit: whole('limit', 1, MAX_LIMIT, DEFAULT_LIMIT),
    offset: whole('offset', 0, Number.MAX_SAFE_INTEGER, 0),
  };
}

/** Rejects ids that are not UUIDs: they can never match a stored record. */
export function checkId(id) {
  if (!UUID.test(id)) throw new NotFoundError('Farm record not found');
  return id;
}

/** In-memory store of farm records, newest first. Replace with a database-backed store exposing add(), list(), get(), all(), replace() and remove(). */
export function createFarmRecordStore(now = () => new Date()) {
  const records = new Map();
  const find = (id) => {
    const record = records.get(id);
    if (!record) throw new NotFoundError('Farm record not found');
    return record;
  };
  /** Finds a record and checks the user owns it; anyone else gets a ForbiddenError. */
  const owned = (id, userId) => {
    const record = find(id);
    if (record.ownerId !== userId) throw new ForbiddenError('You can only change your own farm records');
    return record;
  };
  return {
    add(fields, ownerId) {
      const stamp = now().toISOString();
      const record = { id: randomUUID(), ownerId, ...fields, createdAt: stamp, updatedAt: stamp };
      records.set(record.id, record);
      if (records.size > MAX_RECORDS) records.delete(records.keys().next().value);
      return record;
    },
    list({ crop, limit, offset }, userId) {
      const matches = [...records.values()].reverse().filter((r) => r.ownerId === userId && (!crop || r.crop === crop));
      return { total: matches.length, limit, offset, items: matches.slice(offset, offset + limit) };
    },
    all: () => [...records.values()],
    /** Income is private, so a record is only readable by its owner; anyone else sees it as not found. */
    get(id, userId) {
      const record = find(id);
      if (record.ownerId !== userId) throw new NotFoundError('Farm record not found');
      return record;
    },
    replace(id, fields, userId) {
      const record = { ...owned(id, userId), ...fields, updatedAt: now().toISOString() };
      records.set(id, record);
      return record;
    },
    remove(id, userId) {
      owned(id, userId);
      records.delete(id);
    },
  };
}
