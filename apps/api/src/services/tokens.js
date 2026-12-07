import { jwtVerify, SignJWT } from 'jose';

const ISSUER = 'sk-music-universe';
const AUDIENCE = 'sk-web';
const key = (secret) => new TextEncoder().encode(secret);

/** Short-lived access token (HS256). Held in memory by the client, never in localStorage. */
export function signAccessToken({ userId, sessionId, role }, { secret, ttlSeconds }) {
  return new SignJWT({ sid: sessionId, role })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(String(userId))
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ttlSeconds}s`)
    .sign(key(secret));
}

export async function verifyAccessToken(token, { secret }) {
  const { payload } = await jwtVerify(token, key(secret), { issuer: ISSUER, audience: AUDIENCE, algorithms: ['HS256'] });
  return { userId: payload.sub, sessionId: payload.sid, role: payload.role };
}
