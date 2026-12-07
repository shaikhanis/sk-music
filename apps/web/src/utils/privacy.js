/** Masks an email for display: keeps the first two characters and the domain (DPDP data minimisation). */
export function maskEmail(email) {
  const [user, domain] = String(email).split('@');
  if (!domain) return '••••';
  // A fixed-length mask, so the length of the address is not revealed either.
  return `${user.slice(0, 2)}${'•'.repeat(4)}@${domain}`;
}
