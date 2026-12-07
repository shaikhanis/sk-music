import { inject } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { disconnectDb } from '../src/db/connect.js';

// Test-only values (not real secrets).
export const TEST_SECRET = 'test-only-jwt-secret-0123456789abcdefghijklmnop';
export const CRON = 'test-only-cron-secret-0123456789abcdef';

export function makeApp(env = {}, { fetchImpl, log } = {}) {
  const base = inject('mongoUri');
  const db = `sk-test-${Math.random().toString(36).slice(2, 10)}`;
  const uri = base.replace(/\/(\?|$)/, `/${db}$1`);
  const config = loadConfig({ NODE_ENV: 'test', MONGODB_URI: uri, JWT_ACCESS_SECRET: TEST_SECRET, ADMIN_EMAILS: 'admin@example.com', CRON_SECRET: CRON, ...env });
  const quietLog = { info() {}, warn() {}, error() {} };
  const app = createApp({ config, log: log ?? quietLog, quiet: true, fetchImpl });
  return { app, config, agent: () => request.agent(app) };
}

export async function cleanup() {
  if (mongoose.connection.readyState === 1) await mongoose.connection.dropDatabase();
  await disconnectDb();
}

let n = 0;
/** Registers a user; returns a supertest agent holding the refresh cookie plus the access token. */
export async function signUp(app, { email, password = 'correct-horse-42', displayName = 'Test Listener' } = {}) {
  n += 1;
  const agent = request.agent(app);
  const address = email ?? `listener${n}-${Date.now()}@example.com`;
  const res = await agent.post('/api/v1/auth/register').send({ email: address, password, displayName });
  if (res.status !== 201) throw new Error(`register failed ${res.status} ${JSON.stringify(res.body)}`);
  const token = res.body.data.accessToken;
  return { agent, token, user: res.body.data.user, email: address, password, auth: { Authorization: `Bearer ${token}` } };
}
