import { randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEY_LENGTH = 64;

export class DuplicateEmailError extends Error {
  constructor() {
    super('Email is already registered');
    this.name = 'DuplicateEmailError';
  }
}

export const normalizeEmail = (email) => email.trim().toLowerCase();

/** Hashes a password with scrypt and a random salt; returns "salt:hash" in hex. */
export async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, KEY_LENGTH);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

export async function verifyPassword(password, stored) {
  const [saltHex, hashHex] = stored.split(':');
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scryptAsync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(actual, expected);
}

/** In-process user store keyed by normalised email. Emails are unique. */
export function createUserStore() {
  const byEmail = new Map();
  return {
    create({ email, passwordHash }) {
      const key = normalizeEmail(email);
      if (byEmail.has(key)) return Promise.reject(new DuplicateEmailError());
      const user = { id: randomUUID(), email: key, passwordHash };
      byEmail.set(key, user);
      return Promise.resolve(user);
    },
    findByEmail(email) {
      return Promise.resolve(byEmail.get(normalizeEmail(email)) ?? null);
    },
  };
}

/**
 * Postgres-backed user store, so accounts survive restarts. The table is created on first use.
 * Emails are unique; a second sign-up with the same email gets DuplicateEmailError.
 */
export function createPgUserStore(pool) {
  let ready;
  const init = () => (ready ??= pool.query(
    `CREATE TABLE IF NOT EXISTS farmer_users (
       id uuid PRIMARY KEY,
       email text UNIQUE NOT NULL,
       password_hash text NOT NULL,
       created_at timestamptz NOT NULL DEFAULT now()
     )`,
  ).catch((error) => {
    ready = undefined;
    throw error;
  }));
  return {
    async create({ email, passwordHash }) {
      await init();
      const user = { id: randomUUID(), email: normalizeEmail(email), passwordHash };
      try {
        await pool.query('INSERT INTO farmer_users (id, email, password_hash) VALUES ($1, $2, $3)', [user.id, user.email, user.passwordHash]);
      } catch (error) {
        if (error.code === '23505') throw new DuplicateEmailError();
        throw error;
      }
      return user;
    },
    async findByEmail(email) {
      await init();
      const { rows } = await pool.query('SELECT id, email, password_hash FROM farmer_users WHERE email = $1', [normalizeEmail(email)]);
      return rows[0] ? { id: rows[0].id, email: rows[0].email, passwordHash: rows[0].password_hash } : null;
    },
  };
}
