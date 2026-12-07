import crypto from 'node:crypto';
import { z } from 'zod';

/**
 * Server configuration, read once from process.env and validated.
 * Secrets are never logged. Missing optional integrations switch features off cleanly
 * (the API reports "not configured") instead of crashing.
 */
const list = (v) => (v ? v.split(',').map((s) => s.trim()).filter(Boolean) : []);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGODB_URI: z.string().optional(),
  JWT_ACCESS_SECRET: z.string().optional(),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  APP_ORIGINS: z.string().optional(),
  PUBLIC_APP_URL: z.string().optional(),
  TRUST_PROXY: z.string().optional(),
  ADMIN_EMAILS: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default('gpt-4.1-mini'),
  CRON_SECRET: z.string().optional(),
  YOUTUBE_API_KEY: z.string().optional(),
});

export function loadConfig(env = process.env) {
  const parsed = schema.parse(env);
  const production = parsed.NODE_ENV === 'production';
  let jwtSecret = parsed.JWT_ACCESS_SECRET && parsed.JWT_ACCESS_SECRET.length >= 32 ? parsed.JWT_ACCESS_SECRET : null;
  let ephemeralSecret = false;
  if (!jwtSecret && !production) {
    // Development only: a random per-process secret (sessions end when the server restarts).
    jwtSecret = crypto.randomBytes(48).toString('base64url');
    ephemeralSecret = true;
  }
  return Object.freeze({
    env: parsed.NODE_ENV,
    production,
    port: parsed.PORT,
    mongoUri: parsed.MONGODB_URI || null,
    jwtSecret,
    ephemeralSecret,
    accessTtl: parsed.ACCESS_TOKEN_TTL_SECONDS,
    refreshTtlMs: parsed.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
    origins: list(parsed.APP_ORIGINS),
    publicAppUrl: parsed.PUBLIC_APP_URL || null,
    trustProxy: parsed.TRUST_PROXY ?? (production ? '1' : 'loopback'),
    adminEmails: list(parsed.ADMIN_EMAILS).map((e) => e.toLowerCase()),
    email: parsed.RESEND_API_KEY && parsed.EMAIL_FROM ? { apiKey: parsed.RESEND_API_KEY, from: parsed.EMAIL_FROM } : null,
    openai: parsed.OPENAI_API_KEY ? { apiKey: parsed.OPENAI_API_KEY, model: parsed.OPENAI_MODEL } : null,
    cronSecret: parsed.CRON_SECRET && parsed.CRON_SECRET.length >= 24 ? parsed.CRON_SECRET : null,
    youtubeKey: parsed.YOUTUBE_API_KEY || null,
  });
}
