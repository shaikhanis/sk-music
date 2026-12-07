import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { normalizeYouTubeOEmbed } from '@sk/music-engine';
import { cleanup, makeApp, signUp } from './helpers.js';

const { app } = makeApp();
afterAll(cleanup);

// Shape of a YouTube oEmbed answer for a real video id; used only as metadata, never played here.
const ytTrack = normalizeYouTubeOEmbed('dQw4w9WgXcQ', { title: 'Rick Astley - Never Gonna Give You Up (Official Video)', author_name: 'Rick Astley', thumbnail_url: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg' });

describe('library', () => {
  it('likes catalogue songs, saves albums, follows artists and rejects unknown ids', async () => {
    const u = await signUp(app);
    expect((await request(app).put('/api/v1/library/track/lag-ja-gale').set(u.auth).send({})).status).toBe(200);
    expect((await request(app).put('/api/v1/library/track/lag-ja-gale').set(u.auth).send({})).status).toBe(200); // idempotent
    expect((await request(app).put('/api/v1/library/artist/kishore-kumar').set(u.auth).send({})).status).toBe(200);
    expect((await request(app).put('/api/v1/library/track/no-such-song').set(u.auth).send({})).status).toBe(400);
    expect((await request(app).put('/api/v1/library/album/no-such-album').set(u.auth).send({})).status).toBe(400);
    const lib = await request(app).get('/api/v1/library').set(u.auth);
    expect(lib.body.data).toMatchObject({ likedTrackIds: ['lag-ja-gale'], followedArtistIds: ['kishore-kumar'], savedAlbumIds: [], savedMovieIds: [] });
    expect((await request(app).put('/api/v1/library/movie/ddlj').set(u.auth).send({})).status).toBe(200);
    await request(app).delete('/api/v1/library/track/lag-ja-gale').set(u.auth);
    expect((await request(app).get('/api/v1/library').set(u.auth)).body.data.likedTrackIds).toEqual([]);
  });

  it('stores provider songs only with a contract-valid snapshot and returns it on other devices', async () => {
    const u = await signUp(app);
    expect((await request(app).put(`/api/v1/library/track/${encodeURIComponent(ytTrack.id)}`).set(u.auth).send({})).status).toBe(400);
    const forged = { ...ytTrack, streamUrl: 'https://example.com/ripped.mp3' };
    expect((await request(app).put(`/api/v1/library/track/${encodeURIComponent(ytTrack.id)}`).set(u.auth).send({ track: forged })).status).toBe(400);
    expect((await request(app).put(`/api/v1/library/track/${encodeURIComponent(ytTrack.id)}`).set(u.auth).send({ track: ytTrack })).status).toBe(200);
    const lib = await request(app).get('/api/v1/library').set(u.auth);
    expect(lib.body.data.tracks[0]).toMatchObject({ id: ytTrack.id, playbackType: 'youtube_embed', streamUrl: null });
  });

  it("keeps one user's library invisible to another", async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    await request(app).put('/api/v1/library/track/lag-ja-gale').set(a.auth).send({});
    expect((await request(app).get('/api/v1/library').set(b.auth)).body.data.likedTrackIds).toEqual([]);
  });

  it('imports the guest library once, without duplicates', async () => {
    const u = await signUp(app);
    const body = { likedTrackIds: ['lag-ja-gale'], followedArtistIds: ['kishore-kumar'], history: [{ trackId: 'lag-ja-gale', at: '2026-12-01T10:00:00.000Z' }], playlists: [{ title: 'Road trip', trackIds: ['lag-ja-gale'] }] };
    const first = await request(app).post('/api/v1/library/import').set(u.auth).send(body);
    expect(first.status).toBe(200);
    expect(first.body.data.imported).toEqual({ library: 2, history: 1, playlists: 1 });
    const again = await request(app).post('/api/v1/library/import').set(u.auth).send(body);
    expect(again.body.data.imported).toMatchObject({ history: 0, playlists: 0 });
    expect((await request(app).get('/api/v1/playlists').set(u.auth)).body.data.items).toHaveLength(1);
  });
});

describe('history', () => {
  it('records plays only with consent, de-duplicates and paginates', async () => {
    const u = await signUp(app);
    expect((await request(app).post('/api/v1/history').set(u.auth).send({ trackId: 'lag-ja-gale' })).body.data.recorded).toBe(true);
    expect((await request(app).post('/api/v1/history').set(u.auth).send({ trackId: 'lag-ja-gale' })).body.data.recorded).toBe(false);
    await request(app).patch('/api/v1/users/me').set(u.auth).send({ settings: { rememberHistory: false } });
    expect((await request(app).post('/api/v1/history').set(u.auth).send({ trackId: 'tum-hi-ho' })).body.data.recorded).toBe(false);
    const list = await request(app).get('/api/v1/history?limit=10').set(u.auth);
    expect(list.body.data.items.map((i) => i.trackId)).toEqual(['lag-ja-gale']);
    await request(app).delete('/api/v1/history').set(u.auth);
    expect((await request(app).get('/api/v1/history').set(u.auth)).body.data.items).toEqual([]);
  });

  it('keeps recent searches unique and clearable', async () => {
    const u = await signUp(app);
    await request(app).post('/api/v1/history/searches').set(u.auth).send({ query: 'arijit' });
    await request(app).post('/api/v1/history/searches').set(u.auth).send({ query: 'kishore' });
    await request(app).post('/api/v1/history/searches').set(u.auth).send({ query: 'arijit' });
    expect((await request(app).get('/api/v1/history/searches').set(u.auth)).body.data.map((s) => s.query)).toEqual(['arijit', 'kishore']);
    await request(app).delete('/api/v1/history/searches').set(u.auth);
    expect((await request(app).get('/api/v1/history/searches').set(u.auth)).body.data).toEqual([]);
  });
});
