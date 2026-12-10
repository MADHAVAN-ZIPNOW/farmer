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
