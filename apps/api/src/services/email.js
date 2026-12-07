/**
 * Transactional email through Resend's HTTP API (no SDK). Without RESEND_API_KEY and
 * EMAIL_FROM the message is not sent; in development the link is printed to the server log
 * so the flow can be tested locally. It is never logged in production.
 */
import { maskEmail } from '../utils/privacy.js';

export function createEmailService(config, { fetchImpl = globalThis.fetch, log = console } = {}) {
  return {
    configured: Boolean(config.email),
    async send({ to, subject, text }) {
      if (!config.email) {
        if (!config.production) log.info(`[email:dev] to=${maskEmail(to)} subject="${subject}"\n${text}`);
        else log.warn('[email] not configured: message not sent');
        return { sent: false };
      }
      const res = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${config.email.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: config.email.from, to: [to], subject, text }),
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) log.warn(`[email] provider responded ${res.status}`);
      return { sent: res.ok };
    },
  };
}
