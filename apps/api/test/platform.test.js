import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { cleanup, makeApp, signUp } from './helpers.js';

const { app } = makeApp();
afterAll(cleanup);
const quiet = { info() {}, warn() {}, error() {} };

describe('health and platform', () => {
  it('reports health with configuration as booleans only', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: 'ok', db: 'up', auth: true, ai: 'rules' });
    expect(JSON.stringify(res.body)).not.toMatch(/mongodb:|secret/i);
  });

  it('degrades cleanly without a database', async () => {
    const bare = createApp({ config: loadConfig({ NODE_ENV: 'test' }), log: quiet, quiet: true });
    const health = await request(bare).get('/api/v1/health');
    expect(health.status).toBe(503);
    expect(health.body.data.db).toBe('not_configured');
    const reg = await request(bare).post('/api/v1/auth/register').send({ email: 'a@example.com', password: 'correct-horse-42', displayName: 'A' });
    expect(reg.status).toBe(503);
    expect(reg.body.error.code).toBe('database_not_configured');
    expect((await request(bare).get('/api/v1/music/search?q=lag%20ja%20gale')).status).toBe(200);
    expect((await request(bare).get('/api/v1/accounts')).body.data).toEqual({ available: false });
    expect((await request(app).get('/api/v1/accounts')).body.data).toEqual({ available: true });
  });

  it('refuses to start auth in production without a strong secret', async () => {
    const prod = createApp({ config: loadConfig({ NODE_ENV: 'production', MONGODB_URI: 'mongodb://127.0.0.1:9/none' }), log: quiet, quiet: true });
    const res = await request(prod).post('/api/v1/auth/login').send({ email: 'a@example.com', password: 'x' });
    expect([503]).toContain(res.status);
  });

  it('sends security headers and never caches API responses', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('returns JSON errors for unknown routes, bad JSON and huge bodies', async () => {
    expect((await request(app).get('/api/v1/nope')).body.error.code).toBe('not_found');
    const bad = await request(app).post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('invalid_json');
    const huge = await request(app).post('/api/v1/auth/login').send({ email: 'a@example.com', password: 'x'.repeat(300_000) });
    expect(huge.status).toBe(413);
  });

  it('CORS is closed by default and open only to configured origins', async () => {
    const closed = await request(app).options('/api/v1/health').set('Origin', 'https://evil.example');
    expect(closed.headers['access-control-allow-origin']).toBeUndefined();
    const { app: open } = makeApp({ APP_ORIGINS: 'https://sk.example' });
    const res = await request(open).options('/api/v1/health').set('Origin', 'https://sk.example');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('https://sk.example');
  });

  it('rate-limits sign-in attempts outside tests', async () => {
    const limited = makeApp({ NODE_ENV: 'development' }).app;
    let last;
    for (let i = 0; i < 31; i += 1) last = await request(limited).post('/api/v1/auth/login').send({});
    expect(last.status).toBe(429);
    expect(last.body.error.code).toBe('rate_limited');
  });
});

describe('music and AI endpoints', () => {
  it('searches the catalogue and marks metadata as not directly playable', async () => {
    const res = await request(app).get('/api/v1/music/search?q=lag%20ja%20gale');
    expect(res.body.data.tracks[0]).toMatchObject({ id: 'lag-ja-gale', playbackType: 'none' });
    expect((await request(app).get('/api/v1/music/trending')).body.data.tracks.length).toBeGreaterThan(5);
  });

  it('interprets commands with the rule-based parser when no AI key is set', async () => {
    const play = await request(app).post('/api/v1/ai/interpret').send({ text: 'arijit ke sad songs chalao' });
    expect(play.body.data).toMatchObject({ intent: 'play', source: 'rules' });
    const vol = await request(app).post('/api/v1/ai/interpret').send({ text: 'volume kam karo' });
    expect(vol.body.data).toMatchObject({ intent: 'volume', params: { direction: 'down' } });
  });

  it('uses the AI provider when configured, but only accepts schema-valid commands', async () => {
    const reply = (content) => async () => ({ ok: true, json: async () => ({ choices: [{ message: { content: JSON.stringify(content) } }] }) });
    const good = makeApp({ OPENAI_API_KEY: 'test-key-not-real' }, { fetchImpl: reply({ intent: 'repeat', params: { query: null, mode: 'one', direction: null, level: null, enabled: null, reason: null, filters: null } }) }).app;
    expect((await request(good).post('/api/v1/ai/interpret').send({ text: 'is gaane ko baar baar bajao' })).body.data).toMatchObject({ intent: 'repeat', params: { mode: 'one' }, source: 'openai' });
    // A model answer outside the schema (e.g. an invented "deleteAccount" intent) is ignored.
    const evil = makeApp({ OPENAI_API_KEY: 'test-key-not-real' }, { fetchImpl: reply({ intent: 'deleteAccount', params: {} }) }).app;
    expect((await request(evil).post('/api/v1/ai/interpret').send({ text: 'next song' })).body.data).toMatchObject({ intent: 'next', source: 'rules' });
  });

  it('notifications are private to their owner', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const list = await request(app).get('/api/v1/notifications').set(a.auth);
    expect(list.body.data.items).toEqual([]);
    expect((await request(app).post('/api/v1/notifications/aaaaaaaaaaaaaaaaaaaaaaaa/read').set(b.auth)).status).toBe(404);
  });
});
