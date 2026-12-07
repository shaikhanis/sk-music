import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { AuditLog, PasswordReset, Session, User } from '../src/models/index.js';
import { sha256 } from '../src/utils/crypto.js';
import { cleanup, makeApp, signUp } from './helpers.js';

const { app } = makeApp();
afterAll(cleanup);

const cookieOf = (res) => (res.headers['set-cookie'] ?? []).find((c) => c.startsWith('sk_rt='));

describe('registration', () => {
  it('creates an account, hashes the password with Argon2id and sets a secure refresh cookie', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({ email: 'New.User@Example.com', password: 'correct-horse-42', displayName: 'New User' });
    expect(res.status).toBe(201);
    expect(res.body.data.user).toMatchObject({ email: 'new.user@example.com', displayName: 'New User', role: 'user' });
    expect(res.body.data.accessToken).toMatch(/^ey/);
    expect(res.body.data.user.passwordHash).toBeUndefined();
    const cookie = cookieOf(res);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Strict/i);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
    const stored = await User.findOne({ email: 'new.user@example.com' }).select('+passwordHash').lean();
    expect(stored.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it('rejects weak or invalid input with field-level errors', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({ email: 'not-an-email', password: 'short', displayName: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('validation_failed');
    expect(res.body.error.details.map((d) => d.field)).toEqual(expect.arrayContaining(['email', 'password', 'displayName']));
  });

  it('refuses duplicate emails', async () => {
    await signUp(app, { email: 'dup@example.com' });
    const res = await request(app).post('/api/v1/auth/register').send({ email: 'DUP@example.com', password: 'another-pass-77', displayName: 'Dup' });
    expect(res.status).toBe(409);
  });

  it('makes bootstrap admins from ADMIN_EMAILS only', async () => {
    const admin = await signUp(app, { email: 'admin@example.com' });
    expect(admin.user.role).toBe('admin');
  });

  it('rejects unknown fields and operator injection', async () => {
    const extra = await request(app).post('/api/v1/auth/register').send({ email: 'x@example.com', password: 'correct-horse-42', displayName: 'X', role: 'admin' });
    expect(extra.status).toBe(400);
    const inject = await request(app).post('/api/v1/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } });
    expect(inject.status).toBe(400);
    expect(inject.body.error.code).toBe('invalid_input');
  });
});

describe('sign in, refresh and sign out', () => {
  it('signs in with the right password only, with the same message for unknown accounts', async () => {
    const u = await signUp(app);
    const wrong = await request(app).post('/api/v1/auth/login').send({ email: u.email, password: 'wrong-password-1' });
    const unknown = await request(app).post('/api/v1/auth/login').send({ email: 'nobody@example.com', password: 'wrong-password-1' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
    const right = await request(app).post('/api/v1/auth/login').send({ email: u.email, password: u.password });
    expect(right.status).toBe(200);
  });

  it('locks the account after 5 failed attempts', async () => {
    const u = await signUp(app);
    for (let i = 0; i < 5; i += 1) await request(app).post('/api/v1/auth/login').send({ email: u.email, password: 'wrong-password-1' });
    const locked = await request(app).post('/api/v1/auth/login').send({ email: u.email, password: u.password });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe('account_locked');
    expect(await AuditLog.exists({ action: 'auth.locked' })).toBeTruthy();
  });

  it('rotates the refresh token, and a replayed old token ends the session', async () => {
    const u = await signUp(app);
    const first = await u.agent.post('/api/v1/auth/refresh');
    expect(first.status).toBe(200);
    const oldCookie = cookieOf(first);
    const second = await u.agent.post('/api/v1/auth/refresh');
    expect(second.status).toBe(200);
    expect(cookieOf(second)).not.toBe(oldCookie);

    // An attacker replays the stolen, already-rotated token.
    const replay = await request(app).post('/api/v1/auth/refresh').set('Cookie', oldCookie.split(';')[0]);
    expect(replay.status).toBe(401);
    // The whole session is now revoked, so the legitimate client is signed out too.
    expect((await u.agent.post('/api/v1/auth/refresh')).status).toBe(401);
    expect(await AuditLog.exists({ action: 'auth.refresh_reuse_detected' })).toBeTruthy();
  });

  it('answers a guest (no refresh cookie) as signed out without an error', async () => {
    const res = await request(app).post('/api/v1/auth/refresh');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ user: null, accessToken: null });
  });

  it('refuses refresh from an untrusted origin (CSRF)', async () => {
    const u = await signUp(app);
    const res = await u.agent.post('/api/v1/auth/refresh').set('Origin', 'https://evil.example');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('untrusted_origin');
  });

  it('logout revokes the session immediately, including the access token', async () => {
    const u = await signUp(app);
    expect((await request(app).get('/api/v1/users/me').set(u.auth)).status).toBe(200);
    await u.agent.post('/api/v1/auth/logout');
    expect((await request(app).get('/api/v1/users/me').set(u.auth)).status).toBe(401);
    // The cookie was cleared, so refresh answers "signed out" and issues no token.
    const after = await u.agent.post('/api/v1/auth/refresh');
    expect(after.body.data.accessToken).toBeNull();
  });

  it('rejects missing, malformed and forged tokens', async () => {
    expect((await request(app).get('/api/v1/users/me')).status).toBe(401);
    expect((await request(app).get('/api/v1/users/me').set('Authorization', 'Bearer nonsense')).status).toBe(401);
    const forged = 'eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.';
    expect((await request(app).get('/api/v1/users/me').set('Authorization', `Bearer ${forged}`)).status).toBe(401);
  });
});

describe('devices', () => {
  it('lists sessions and revokes the others', async () => {
    const u = await signUp(app);
    const other = request.agent(app);
    await other.post('/api/v1/auth/login').send({ email: u.email, password: u.password });
    const list = await request(app).get('/api/v1/auth/sessions').set(u.auth);
    expect(list.body.data).toHaveLength(2);
    expect(list.body.data.filter((s) => s.current)).toHaveLength(1);
    await request(app).delete('/api/v1/auth/sessions').set(u.auth);
    expect((await other.post('/api/v1/auth/refresh')).status).toBe(401);
    expect((await request(app).get('/api/v1/users/me').set(u.auth)).status).toBe(200);
  });
});

describe('password reset', () => {
  it('answers the same for unknown emails and resets with a one-time token', async () => {
    const sent = [];
    const { app: app2 } = makeApp();
    const u = await signUp(app2);
    const unknown = await request(app2).post('/api/v1/auth/forgot-password').send({ email: 'nobody@example.com' });
    const known = await request(app2).post('/api/v1/auth/forgot-password').send({ email: u.email });
    expect(unknown.status).toBe(202);
    expect(known.status).toBe(202);
    expect(unknown.body.data.message).toBe(known.body.data.message);
    void sent;

    // The token is only ever emailed; the database holds its hash. Create one directly for the test.
    const user = await User.findOne({ email: u.email }).lean();
    expect(await PasswordReset.countDocuments({ userId: user._id })).toBe(1);
    const token = 'test-reset-token-abcdefghijklmnopqrstuvwxyz';
    await PasswordReset.create({ userId: user._id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 60_000) });

    const reset = await request(app2).post('/api/v1/auth/reset-password').send({ token, password: 'brand-new-pass-99' });
    expect(reset.status).toBe(200);
    expect((await request(app2).post('/api/v1/auth/reset-password').send({ token, password: 'again-new-pass-99' })).status).toBe(400);
    expect((await request(app2).get('/api/v1/users/me').set(u.auth)).status).toBe(401); // all sessions ended
    expect((await request(app2).post('/api/v1/auth/login').send({ email: u.email, password: 'brand-new-pass-99' })).status).toBe(200);
    expect(await Session.countDocuments({ userId: user._id, revokedReason: 'password_reset' })).toBeGreaterThan(0);
  });

  it('builds the reset link from configuration, never from the Host header', async () => {
    const lines = [];
    const log = { info: (m) => lines.push(String(m)), warn: (m) => lines.push(String(m)), error() {} };
    const { app: app3 } = makeApp({ PUBLIC_APP_URL: 'https://sk.example.com' }, { log });
    const u = await signUp(app3);
    await request(app3).post('/api/v1/auth/forgot-password').set('Host', 'evil.example.net').send({ email: u.email });
    const mail = lines.find((l) => l.startsWith('[email:dev]'));
    expect(mail).toContain('https://sk.example.com/reset-password?token=');
    expect(mail).not.toContain('evil.example.net');
    expect(mail).not.toContain(u.email); // the recipient is masked in logs
  });
});
