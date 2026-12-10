import { randomUUID } from 'node:crypto';
import { ValidationError } from './crops.js';

export const ALTERNATIVE_TYPES = Object.freeze(['fertilizer', 'pesticide']);
const MAX_POSTS = 10_000;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

/** Reads a trimmed string field with a length limit; returns null when an optional field is absent. */
export function text(body, name, max, required = true) {
  const value = body[name];
  if (value === undefined || value === null || value === '') {
    if (required) throw new ValidationError(`${name} is required`);
    return null;
  }
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > max) {
    throw new ValidationError(`${name} must be a non-empty string of at most ${max} characters`);
  }
  return value.trim();
}

/** Normalises a problem or crop name so filters match regardless of case and spacing. */
export const normalise = (value) => value.toLowerCase().replace(/\s+/g, ' ');

function checkType(value) {
  if (!ALTERNATIVE_TYPES.includes(value)) {
    throw new ValidationError(`replaces must be one of: ${ALTERNATIVE_TYPES.join(', ')}`);
  }
  return value;
}

/** Validates the body of POST /api/v1/knowledge-posts and returns the fields to store. */
export function parseNewPost(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('Request body must be a JSON object');
  }
  const replaces = checkType((text(body, 'replaces', 20) ?? '').toLowerCase());
  const crop = text(body, 'crop', 60, false);
  return {
    title: text(body, 'title', 120),
    problem: normalise(text(body, 'problem', 60)),
    replaces,
    crop: crop && normalise(crop),
    description: text(body, 'description', 4000),
  };
}

/** Parses the list query: problem, replaces and crop filters plus limit and offset paging. */
export function parseListQuery(query) {
  const one = (name) => {
    const value = query[name];
    if (value === undefined || value === '') return null;
    if (typeof value !== 'string') throw new ValidationError(`${name} must be a single value`);
    return normalise(value.trim());
  };
  const integer = (name, fallback, min, max) => {
    const raw = query[name];
    if (raw === undefined || raw === '') return fallback;
    const value = typeof raw === 'string' && /^\d{1,15}$/.test(raw) ? Number(raw) : NaN;
    if (!Number.isSafeInteger(value) || value < min || value > max) {
      throw new ValidationError(`${name} must be an integer from ${min} up to ${max}`);
    }
    return value;
  };
  const replaces = one('replaces');
  if (replaces) checkType(replaces);
  return {
    problem: one('problem'),
    replaces,
    crop: one('crop'),
    limit: integer('limit', DEFAULT_LIMIT, 1, MAX_LIMIT),
    offset: integer('offset', 0, 0, Number.MAX_SAFE_INTEGER),
  };
}

/** In-memory store of knowledge posts, newest first. Replace with a database-backed store exposing add() and list(). */
export function createKnowledgePostStore(now = () => new Date()) {
  const posts = [];
  return {
    add(fields) {
      const post = { id: randomUUID(), ...fields, createdAt: now().toISOString() };
      posts.unshift(post);
      if (posts.length > MAX_POSTS) posts.pop();
      return post;
    },
    list({ problem, replaces, crop, limit, offset }) {
      const matches = posts.filter((p) => (!problem || p.problem === problem)
        && (!replaces || p.replaces === replaces) && (!crop || p.crop === crop));
      return { total: matches.length, limit, offset, items: matches.slice(offset, offset + limit) };
    },
  };
}
