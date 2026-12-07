/** Masks an email for display: keeps the first two characters and the domain (DPDP data minimisation). */
export function maskEmail(email) {
  const [user, domain] = String(email).split('@');
  if (!domain) return '••••';
  return `${user.slice(0, 2)}${'•'.repeat(Math.max(3, user.length - 2))}@${domain}`;
}
