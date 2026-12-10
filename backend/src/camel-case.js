const NOT_CAMEL = /^[^a-z]|[_-]|^[a-z0-9]*[A-Z]{2,}[a-z]*$/;

import { sendError } from './errors.js';

/** Returns the first object key (at any depth) that is not camelCase, or null. */
export function findNonCamelKey(value, depth = 0) {
  if (value === null || typeof value !== 'object' || depth > 20) return null;
  if (Array.isArray(value)) {
    for (const item of value) {
      const bad = findNonCamelKey(item, depth + 1);
      if (bad) return bad;
    }
    return null;
  }
  for (const [key, inner] of Object.entries(value)) {
    if (NOT_CAMEL.test(key)) return key;
    const bad = findNonCamelKey(inner, depth + 1);
    if (bad) return bad;
  }
  return null;
}

/** Express middleware: JSON request bodies under /api/v1 must use camelCase field names. */
export function requireCamelCaseBody(req, res, next) {
  const bad = findNonCamelKey(req.body);
  if (bad) return sendError(res, 400, 'validation_error', `Field "${bad}" must be camelCase`);
  return next();
}
