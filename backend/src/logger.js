/**
 * The only approved logging path for backend code. Personal data must never
 * reach the log, so nothing free-form is accepted:
 *  - the event must be one of APPROVED_EVENTS, anything else is logged as
 *    "invalid_event" and the supplied text is dropped;
 *  - only allowlisted field names are written;
 *  - field values must be numbers, booleans or short upper-case codes (e.g. GET).
 */
export const APPROVED_EVENTS = Object.freeze([
  'server_started',
  'server_stopped',
  'request_completed',
  'request_failed',
  'config_loaded',
  'startup_failed',
]);

export const ALLOWED_FIELDS = Object.freeze(['status', 'method', 'durationMs', 'code', 'variable']);

const CODE_PATTERN = /^[A-Z][A-Z0-9_]{0,31}$/;
const LEVELS = Object.freeze(['info', 'warn', 'error']);

function isSafeValue(value) {
  if (typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  return typeof value === 'string' && CODE_PATTERN.test(value);
}

function sanitizeFields(fields) {
  const clean = {};
  if (fields === null || typeof fields !== 'object') return clean;
  for (const name of ALLOWED_FIELDS) {
    if (Object.hasOwn(fields, name) && isSafeValue(fields[name])) clean[name] = fields[name];
  }
  return clean;
}

/** Creates a logger that writes one JSON line per call to the given stream. */
export function createLogger(stream = process.stdout) {
  function write(level, event, fields) {
    const approved = APPROVED_EVENTS.includes(event);
    const entry = {
      time: new Date().toISOString(),
      level,
      event: approved ? event : 'invalid_event',
      ...(approved ? sanitizeFields(fields) : {}),
    };
    stream.write(`${JSON.stringify(entry)}\n`);
  }
  const logger = {};
  for (const level of LEVELS) logger[level] = (event, fields) => write(level, event, fields);
  return logger;
}

export const logger = createLogger();
