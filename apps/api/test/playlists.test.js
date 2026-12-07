import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { cleanup, makeApp, signUp } from './helpers.js';

const { app } = makeApp();
afterAll(cleanup);

async function create(u, body = {}) {
  const res = await request(app).post('/api/v1/playlists').set(u.auth).send({ title: 'Evening', trackIds: ['lag-ja-gale', 'tum-hi-ho'], ...body });
  expect(res.status).toBe(201);
  return res.body.data;
}

describe('playlists', () => {
  it('creates, renames, adds, reorders, removes, duplicates and deletes', async () => {
    const u = await signUp(app);
    const p = await create(u);
    const id = p.id;
    expect((await request(app).patch(`/api/v1/playlists/${id}`).set(u.auth).send({ title: 'Late evening' })).body.data.title).toBe('Late evening');
    const added = await request(app).post(`/api/v1/playlists/${id}/tracks`).set(u.auth).send({ trackIds: ['kal-ho-naa-ho', 'lag-ja-gale'] });
    expect(added.body.data.trackIds).toEqual(['lag-ja-gale', 'tum-hi-ho', 'kal-ho-naa-ho']);
    const reordered = await request(app).put(`/api/v1/playlists/${id}/tracks`).set(u.auth).send({ trackIds: ['kal-ho-naa-ho', 'lag-ja-gale', 'tum-hi-ho'] });
    expect(reordered.body.data.trackIds[0]).toBe('kal-ho-naa-ho');
    expect((await request(app).put(`/api/v1/playlists/${id}/tracks`).set(u.auth).send({ trackIds: ['kal-ho-naa-ho', 'gerua'] })).status).toBe(400);
    expect((await request(app).delete(`/api/v1/playlists/${id}/tracks/0`).set(u.auth)).body.data.trackIds).toEqual(['lag-ja-gale', 'tum-hi-ho']);
    const copy = await request(app).post(`/api/v1/playlists/${id}/duplicate`).set(u.auth);
    expect(copy.status).toBe(201);
    expect(copy.body.data.title).toBe('Late evening (copy)');
    expect((await request(app).delete(`/api/v1/playlists/${id}`).set(u.auth)).status).toBe(200);
    expect((await request(app).get(`/api/v1/playlists/${id}`).set(u.auth)).status).toBe(404);
  });

  it('enforces ownership: others cannot read private playlists or change any', async () => {
    const owner = await signUp(app);
    const other = await signUp(app);
    const p = await create(owner);
    expect((await request(app).get(`/api/v1/playlists/${p.id}`).set(other.auth)).status).toBe(404);
    expect((await request(app).get(`/api/v1/playlists/${p.id}`)).status).toBe(404);
    expect((await request(app).patch(`/api/v1/playlists/${p.id}`).set(other.auth).send({ title: 'Hijacked' })).status).toBe(404);
    expect((await request(app).delete(`/api/v1/playlists/${p.id}`).set(other.auth)).status).toBe(404);
  });

  it('public playlists get a share link that is read-only', async () => {
    const owner = await signUp(app);
    const other = await signUp(app);
    const p = await create(owner, { visibility: 'public' });
    expect(p.shareId).toMatch(/^[A-Za-z0-9_-]{16,}$/);
    const shared = await request(app).get(`/api/v1/playlists/shared/${p.shareId}`);
    expect(shared.status).toBe(200);
    expect(shared.body.data.shareId).toBeUndefined();
    expect((await request(app).get(`/api/v1/playlists/${p.id}`).set(other.auth)).body.data.canEdit).toBe(false);
    expect((await request(app).post(`/api/v1/playlists/${p.id}/tracks`).set(other.auth).send({ trackIds: ['gerua'] })).status).toBe(403);
    await request(app).patch(`/api/v1/playlists/${p.id}`).set(owner.auth).send({ visibility: 'private' });
    expect((await request(app).get(`/api/v1/playlists/shared/${p.shareId}`)).status).toBe(404);
  });

  it('validates ids and limits', async () => {
    const u = await signUp(app);
    expect((await request(app).get('/api/v1/playlists/not-an-id').set(u.auth)).status).toBe(400);
    expect((await request(app).post('/api/v1/playlists').set(u.auth).send({ title: '' })).status).toBe(400);
    expect((await request(app).post('/api/v1/playlists').set(u.auth).send({ title: 'x', trackIds: ['<script>'] })).status).toBe(400);
  });
});
