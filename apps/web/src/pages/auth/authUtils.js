import { useSelector } from 'react-redux';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** The same rule the server enforces (apps/api/src/validators/common.js). */
export function passwordProblem(pw) {
  if (pw.length < 10) return 'Use at least 10 characters.';
  if (pw.length > 128) return 'Use at most 128 characters.';
  if (!/[A-Za-z]/.test(pw) || !/[0-9\W_]/.test(pw)) return 'Mix letters with numbers or symbols.';
  return null;
}

/** Rough strength estimate for guidance only. The server enforces the real policy. */
export function passwordStrength(pw) {
  if (!pw) return { score: 0, label: '' };
  let score = 0;
  if (pw.length >= 10) score += 1;
  if (pw.length >= 14) score += 1;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score += 1;
  if (/\d/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw)) score += 1;
  const capped = Math.min(4, score);
  return { score: capped, label: ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][capped] };
}

/** Where to go after signing in: only same-site paths, never an absolute URL (open-redirect guard). */
export function safeNext(search) {
  const next = new URLSearchParams(search).get('next');
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\') ? next : '/';
}

export function useAuthState() {
  return useSelector((s) => s.auth);
}

/** Field errors from a 400 response's details ([{ field, message }]). */
export function fieldErrors(error) {
  const out = {};
  for (const d of Array.isArray(error?.details) ? error.details : []) {
    const key = String(d.field ?? '').split('.')[0];
    if (key && !out[key]) out[key] = d.message;
  }
  return out;
}
