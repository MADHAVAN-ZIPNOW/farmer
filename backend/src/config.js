const UNITS = { s: 1, m: 60, h: 3600, d: 86400 };
const MIN_SECRET_LENGTH = 32;

/** Parses "15m", "30d" etc. into seconds. */
export function parseDuration(name, value) {
  const match = /^(\d+)([smhd])$/.exec(value);
  if (!match || Number(match[1]) === 0) {
    throw new Error(`${name} must be a positive number followed by s, m, h or d (got "${value}")`);
  }
  return Number(match[1]) * UNITS[match[2]];
}

/**
 * Builds the application config from environment variables only.
 * Throws one error listing every missing or invalid variable.
 */
export function loadConfig(env = process.env) {
  const errors = [];
  const text = (name) => {
    const value = (env[name] ?? '').trim();
    if (value) return value;
    errors.push(`${name} is required`);
    return '';
  };
  const secret = (name) => {
    const value = text(name);
    if (value && value.length < MIN_SECRET_LENGTH) {
      errors.push(`${name} must be at least ${MIN_SECRET_LENGTH} characters`);
    }
    return value;
  };
  const duration = (name) => {
    const raw = text(name);
    if (!raw) return 0;
    try {
      return parseDuration(name, raw);
    } catch (e) {
      errors.push(e.message);
      return 0;
    }
  };

  const portText = text('PORT');
  const port = Number(portText);
  if (portText && (!Number.isInteger(port) || port < 1 || port > 65535)) {
    errors.push('PORT must be an integer between 1 and 65535');
  }

  const databaseUrl = text('DATABASE_URL');
  if (databaseUrl && !/^postgres(ql)?:\/\//.test(databaseUrl)) {
    errors.push('DATABASE_URL must be a postgres:// or postgresql:// URL');
  }

  const accessSecret = secret('JWT_ACCESS_SECRET');
  const refreshSecret = secret('JWT_REFRESH_SECRET');
  if (accessSecret && accessSecret === refreshSecret) {
    errors.push('JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be different');
  }

  const config = {
    nodeEnv: text('NODE_ENV'),
    port,
    databaseUrl,
    jwt: {
      accessSecret,
      refreshSecret,
      accessTtlSeconds: duration('JWT_ACCESS_TTL'),
      refreshTtlSeconds: duration('JWT_REFRESH_TTL'),
    },
    weatherApiKey: text('WEATHER_API_KEY'),
  };

  if (errors.length) throw new Error(`Invalid configuration:\n- ${errors.join('\n- ')}`);
  return Object.freeze(config);
}
