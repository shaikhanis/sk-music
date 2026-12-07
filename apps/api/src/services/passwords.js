import { hash, verify } from '@node-rs/argon2';

/** Argon2id with OWASP-recommended minimums (19 MiB memory, 2 iterations, 1 lane). */
const OPTIONS = { algorithm: 2, memoryCost: 19_456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password) => hash(password, OPTIONS);

export async function verifyPassword(passwordHash, password) {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

// A real hash of a random value, so unknown accounts take as long to reject as wrong passwords.
let dummy = null;
export async function burnTime(password) {
  dummy ??= await hash('sk-timing-equaliser-not-a-password', OPTIONS);
  await verifyPassword(dummy, password);
}
