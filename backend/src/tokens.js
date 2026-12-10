import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

const HEADER = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');

export class TokenError extends Error {
  constructor(reason) {
    super(`Invalid token: ${reason}`);
    this.name = 'TokenError';
    this.reason = reason;
  }
}

const sign = (data, secret) => createHmac('sha256', secret).update(data).digest();

/** Signs an HS256 JWT. `claims` must already contain iat and exp (seconds). */
export function signToken(claims, secret) {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const data = `${HEADER}.${payload}`;
  return `${data}.${sign(data, secret).toString('base64url')}`;
}

/**
 * Verifies signature, algorithm, token type and expiry, and returns the claims.
 * Throws TokenError with reason "malformed", "signature", "type" or "expired".
 */
export function verifyToken(token, secret, type, nowSeconds = Math.floor(Date.now() / 1000)) {
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3 || parts[0] !== HEADER) throw new TokenError('malformed');
  const expected = sign(`${parts[0]}.${parts[1]}`, secret);
  const actual = Buffer.from(parts[2], 'base64url');
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new TokenError('signature');

  let claims;
  try {
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw new TokenError('malformed');
  }
  if (claims === null || typeof claims !== 'object' || typeof claims.sub !== 'string' || !claims.sub) {
    throw new TokenError('malformed');
  }
  if (claims.typ !== type) throw new TokenError('type');
  if (!Number.isInteger(claims.exp) || claims.exp <= nowSeconds) throw new TokenError('expired');
  return claims;
}

/** Issues a short-lived access token for a user id. */
export function issueAccessToken(userId, jwt, nowSeconds = Math.floor(Date.now() / 1000)) {
  return signToken(
    { sub: userId, typ: 'access', iat: nowSeconds, exp: nowSeconds + jwt.accessTtlSeconds },
    jwt.accessSecret,
  );
}

/** Issues a long-lived refresh token with a unique id (jti) so it can be revoked. */
export function issueRefreshToken(userId, jwt, nowSeconds = Math.floor(Date.now() / 1000)) {
  return signToken(
    { sub: userId, typ: 'refresh', jti: randomUUID(), iat: nowSeconds, exp: nowSeconds + jwt.refreshTtlSeconds },
    jwt.refreshSecret,
  );
}

/** In-process record of revoked refresh token ids (jti) that forgets an id once the token has expired anyway. */
export function createRevocationStore() {
  const revoked = new Map();
  return {
    revoke(jti, expiresAt) {
      const now = Math.floor(Date.now() / 1000);
      for (const [id, exp] of revoked) if (exp <= now) revoked.delete(id);
      revoked.set(jti, expiresAt);
      return Promise.resolve();
    },
    isRevoked(jti) {
      return Promise.resolve(revoked.has(jti));
    },
  };
}
