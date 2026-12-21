import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 200;

const KEY_LENGTH = 64;
const COST: ScryptOptions = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, COST, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

/** Returns a message for the user, or null when the password is acceptable. */
export function getPasswordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }

  return password.length > MAX_PASSWORD_LENGTH ? `Use at most ${MAX_PASSWORD_LENGTH} characters.` : null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return `scrypt:${salt.toString("base64")}:${key.toString("base64")}`;
}

/**
 * Checks a password against a stored hash. With no stored hash it still does the
 * same work, so response time does not reveal whether an account exists.
 */
export async function verifyPassword(password: string, stored: string | null | undefined): Promise<boolean> {
  const [scheme, salt, key] = (stored ?? "").split(":");
  const expected = scheme === "scrypt" && key ? Buffer.from(key, "base64") : null;
  const actual = await deriveKey(password.slice(0, MAX_PASSWORD_LENGTH), Buffer.from(salt ?? "", "base64"));

  return expected !== null && expected.length === actual.length && timingSafeEqual(expected, actual);
}
