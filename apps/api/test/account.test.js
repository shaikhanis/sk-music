import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { LibraryItem, Playlist, User } from '../src/models/index.js';
import { cleanup, makeApp, signUp } from './helpers.js';

const { app } = makeApp();
afterAll(cleanup);

describe('profile and settings', () => {
  it('updates the name and settings, rejecting unknown settings', async () => {
    const u = await signUp(app);
    const res = await request(app).patch('/api/v1/users/me').set(u.auth).send({ displayName: 'Renamed', settings: { theme: 'light', rememberHistory: false } });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ displayName: 'Renamed', settings: { theme: 'light', rememberHistory: false, allowYouTube: true } });
    const bad = await request(app).patch('/api/v1/users/me').set(u.auth).send({ settings: { role: 'admin' } });
    expect(bad.status).toBe(400);
  });

  it('changes the password only with the current one and signs out other devices', async () => {
    const u = await signUp(app);
    const other = request.agent(app);
    await other.post('/api/v1/auth/login').send({ email: u.email, password: u.password });
    expect((await request(app).patch('/api/v1/users/me/password').set(u.auth).send({ currentPassword: 'wrong-one-123', newPassword: 'next-password-88' })).status).toBe(400);
    expect((await request(app).patch('/api/v1/users/me/password').set(u.auth).send({ currentPassword: u.password, newPassword: 'next-password-88' })).status).toBe(200);
    expect((await other.post('/api/v1/auth/refresh')).status).toBe(401);
    expect((await request(app).get('/api/v1/users/me').set(u.auth)).status).toBe(200);
  });
});

describe('DPDP: export and deletion', () => {
  it('exports personal data and deletes the account with all of it', async () => {
    const u = await signUp(app);
    await request(app).put('/api/v1/library/track/lag-ja-gale').set(u.auth).send({});
    await request(app).post('/api/v1/playlists').set(u.auth).send({ title: 'Mine', trackIds: ['lag-ja-gale'] });
    const exp = await request(app).get('/api/v1/users/me/export').set(u.auth);
    expect(exp.status).toBe(200);
    expect(exp.body.data.library).toHaveLength(1);
    expect(exp.body.data.playlists).toHaveLength(1);
    expect(JSON.stringify(exp.body)).not.toMatch(/passwordHash|tokenHash/);

    expect((await request(app).delete('/api/v1/users/me').set(u.auth).send({ password: u.password })).status).toBe(400); // confirm missing
    const del = await request(app).delete('/api/v1/users/me').set(u.auth).send({ password: u.password, confirm: 'DELETE' });
    expect(del.status).toBe(200);
    expect(await User.exists({ email: u.email })).toBeNull();
    expect(await LibraryItem.countDocuments({ userId: u.user.id })).toBe(0);
    expect(await Playlist.countDocuments({ ownerId: u.user.id })).toBe(0);
    expect((await request(app).post('/api/v1/auth/login').send({ email: u.email, password: u.password })).status).toBe(401);
  });
});
