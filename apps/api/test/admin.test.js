import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { CRON, cleanup, makeApp, signUp } from './helpers.js';

const { app } = makeApp();
afterAll(cleanup);

describe('admin (server-side RBAC)', () => {
  it('refuses non-admins on every admin route', async () => {
    const u = await signUp(app);
    for (const path of ['/stats', '/users', '/audit', '/providers', '/catalogue']) {
      expect((await request(app).get(`/api/v1/admin${path}`).set(u.auth)).status).toBe(403);
      expect((await request(app).get(`/api/v1/admin${path}`)).status).toBe(401);
    }
  });

  it('lets an admin see stats, masked users and audit logs, and suspend a user', async () => {
    const admin = await signUp(app, { email: 'admin@example.com' });
    const target = await signUp(app, { email: 'target.person@example.com' });
    const stats = await request(app).get('/api/v1/admin/stats').set(admin.auth);
    expect(stats.status).toBe(200);
    expect(stats.body.data.users).toBeGreaterThanOrEqual(2);

    const users = await request(app).get('/api/v1/admin/users?q=target').set(admin.auth);
    expect(users.body.data.items[0].email).toBe('ta******@example.com');
    expect(JSON.stringify(users.body)).not.toContain('target.person@');

    const suspend = await request(app).patch(`/api/v1/admin/users/${target.user.id}`).set(admin.auth).send({ status: 'suspended' });
    expect(suspend.status).toBe(200);
    expect((await request(app).get('/api/v1/users/me').set(target.auth)).status).toBe(401);
    expect((await request(app).post('/api/v1/auth/login').send({ email: target.email, password: target.password })).status).toBe(403);

    expect((await request(app).patch(`/api/v1/admin/users/${admin.user.id}`).set(admin.auth).send({ role: 'user' })).status).toBe(400);
    const auditLog = await request(app).get('/api/v1/admin/audit?action=admin.user_updated').set(admin.auth);
    expect(auditLog.body.data.items).toHaveLength(1);
  });

  it('regex search input is escaped', async () => {
    const admin = await signUp(app, { email: 'admin2@example.com' });
    void admin;
    const a = await request(app).post('/api/v1/auth/login').send({ email: 'admin@example.com', password: 'correct-horse-42' });
    const res = await request(app).get('/api/v1/admin/users?q=.*(').set({ Authorization: `Bearer ${a.body.data.accessToken}` });
    expect(res.status).toBe(200);
    expect(res.body.data.items).toEqual([]);
  });
});

describe('scheduled jobs', () => {
  it('require the cron secret, and skip honestly without a YouTube key', async () => {
    expect((await request(app).get('/api/v1/jobs/sync-releases')).status).toBe(401);
    expect((await request(app).get('/api/v1/jobs/sync-releases').set('Authorization', 'Bearer wrong')).status).toBe(401);
    const run = await request(app).get('/api/v1/jobs/sync-releases').set('Authorization', `Bearer ${CRON}`);
    expect(run.status).toBe(200);
    expect(run.body.data.status).toBe('skipped');
  });
});
