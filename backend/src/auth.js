import { createHmac, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { sendError } from './errors.js';
import { TokenError, issueAccessToken, issueRefreshToken, verifyToken } from './tokens.js';
import { DuplicateEmailError, hashPassword, verifyPassword } from './users.js';

export class AuthError extends Error {}

const encode = (value) => Buffer.from(value).toString('base64url');
const sign = (data, secret) => createHmac('sha256', secret).update(data).digest();

/** Signs an HS256 access token for a user id. */
export function signToken(userId, secret, ttlSeconds = 900, now = () => Date.now()) {
  const header = encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = encode(JSON.stringify({ sub: userId, exp: Math.floor(now() / 1000) + ttlSeconds }));
  return `${header}.${payload}.${sign(`${header}.${payload}`, secret).toString('base64url')}`;
}

/** Verifies a bearer token and returns the user id (its `sub`). Throws AuthError for anything unusable. */
function verifyAccessToken(token, secret, now = () => Date.now()) {
  const fail = () => new AuthError('Authentication required');
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (!secret || parts.length !== 3) throw fail();
  const expected = sign(`${parts[0]}.${parts[1]}`, secret);
  const given = Buffer.from(parts[2], 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw fail();
  let header;
  let claims;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
  } catch {
    throw fail();
  }
  const valid = header?.alg === 'HS256' && typeof claims?.sub === 'string' && claims.sub.length > 0
    && claims.sub.length <= 128 && Number.isFinite(claims.exp) && claims.exp * 1000 > now();
  if (!valid) throw fail();
  return claims.sub;
}

/** Express middleware: sets req.userId from the `Authorization: Bearer` header or fails with 401. */
export function requireUser(secret) {
  return (req, _res, next) => {
    try {
      const match = /^Bearer (\S+)$/.exec(req.get('authorization') ?? '');
      req.userId = verifyAccessToken(match?.[1], secret);
      next();
    } catch (e) {
      next(e);
    }
  };
}

const REASONS = { expired: 'Refresh token has expired', revoked: 'Refresh token has been revoked' };
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;
const MAX_PASSWORD = 128;
// Verified against when the email is unknown, so login timing does not reveal which accounts exist.
const DUMMY_HASH = await hashPassword('not-a-real-password');

const tokenResponse = (userId, jwt) => ({
  accessToken: issueAccessToken(userId, jwt),
  refreshToken: issueRefreshToken(userId, jwt),
  tokenType: 'Bearer',
  expiresIn: jwt.accessTtlSeconds,
  refreshExpiresIn: jwt.refreshTtlSeconds,
});

function credentials(body) {
  const { email, password } = body ?? {};
  if (typeof email !== 'string' || email.length > 254 || !EMAIL_PATTERN.test(email.trim())) {
    return { error: 'email must be a valid email address' };
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
    return { error: `password must be between ${MIN_PASSWORD} and ${MAX_PASSWORD} characters` };
  }
  return { email, password };
}

/**
 * Authentication routes, mounted at /api/v1/auth.
 * `revocations` needs `isRevoked(jti)` and `revoke(jti, expiresAt)`; `users` needs `create` and `findByEmail`; `jwt` is the config.jwt section.
 */
export function createAuthRouter({ jwt, revocations, users }) {
  const router = Router();

  router.post('/register', async (req, res, next) => {
    try {
      const input = credentials(req.body);
      if (input.error) return sendError(res, 400, 'validation_error', input.error);
      let user;
      try {
        user = await users.create({ email: input.email, passwordHash: await hashPassword(input.password) });
      } catch (e) {
        if (e instanceof DuplicateEmailError) return sendError(res, 409, 'email_taken', 'Email is already registered');
        throw e;
      }
      res.set('Cache-Control', 'no-store');
      return res.status(201).json({ user: { id: user.id, email: user.email }, ...tokenResponse(user.id, jwt) });
    } catch (e) {
      return next(e);
    }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const input = credentials(req.body);
      if (input.error) return sendError(res, 400, 'validation_error', input.error);
      const user = await users.findByEmail(input.email);
      const valid = await verifyPassword(input.password, user ? user.passwordHash : DUMMY_HASH);
      if (!user || !valid) return sendError(res, 401, 'invalid_credentials', 'Invalid email or password');
      res.set('Cache-Control', 'no-store');
      return res.json({ user: { id: user.id, email: user.email }, ...tokenResponse(user.id, jwt) });
    } catch (e) {
      return next(e);
    }
  });

  // Issues a new access token from a valid refresh token. The refresh token itself stays valid until it expires or is revoked.
  router.post('/refresh', async (req, res, next) => {
    try {
      const { refreshToken } = req.body ?? {};
      if (typeof refreshToken !== 'string' || !refreshToken) {
        return sendError(res, 400, 'validation_error', 'refreshToken is required');
      }
      let claims;
      try {
        claims = verifyToken(refreshToken, jwt.refreshSecret, 'refresh');
      } catch (e) {
        if (!(e instanceof TokenError)) throw e;
        return sendError(res, 401, 'invalid_token', REASONS[e.reason] ?? 'Refresh token is invalid');
      }
      if (typeof claims.jti !== 'string' || await revocations.isRevoked(claims.jti)) {
        return sendError(res, 401, 'invalid_token', REASONS.revoked);
      }
      res.set('Cache-Control', 'no-store');
      return res.json({
        accessToken: issueAccessToken(claims.sub, jwt),
        tokenType: 'Bearer',
        expiresIn: jwt.accessTtlSeconds,
      });
    } catch (e) {
      return next(e);
    }
  });

  // Revokes the refresh token so /refresh rejects it. Idempotent: an already expired or revoked token also answers 204.
  router.post('/logout', async (req, res, next) => {
    try {
      const { refreshToken } = req.body ?? {};
      if (typeof refreshToken !== 'string' || !refreshToken) {
        return sendError(res, 400, 'validation_error', 'refreshToken is required');
      }
      let claims;
      try {
        claims = verifyToken(refreshToken, jwt.refreshSecret, 'refresh');
      } catch (e) {
        if (!(e instanceof TokenError)) throw e;
        if (e.reason === 'expired') return res.status(204).end();
        return sendError(res, 401, 'invalid_token', 'Refresh token is invalid');
      }
      if (typeof claims.jti !== 'string') return sendError(res, 401, 'invalid_token', 'Refresh token is invalid');
      await revocations.revoke(claims.jti, claims.exp);
      return res.status(204).end();
    } catch (e) {
      return next(e);
    }
  });

  return router;
}
