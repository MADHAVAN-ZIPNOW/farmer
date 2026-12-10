import { randomBytes } from 'node:crypto';
import { signToken } from '../src/auth.js';

/** A fresh signing key per test run, so no key value is ever committed. */
export const SECRET = randomBytes(32).toString('hex');

/** Headers for a request made by the given user. */
export const asUser = (userId = 'farmer-1') => ({ authorization: `Bearer ${signToken(userId, SECRET)}` });
