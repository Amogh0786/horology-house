import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);

const SALT_LENGTH_BYTES = 16;
const DERIVED_KEY_LENGTH_BYTES = 64;
const HASH_PREFIX = "scrypt";

export async function hashPassword(plainPassword: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH_BYTES).toString("hex");
  const derivedKey = (await scrypt(plainPassword, salt, DERIVED_KEY_LENGTH_BYTES)) as Buffer;
  return `${HASH_PREFIX}$${salt}$${derivedKey.toString("hex")}`;
}

export async function verifyPassword(plainPassword: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 3) {
    return false;
  }

  const [prefix, salt, keyHex] = parts;
  if (prefix !== HASH_PREFIX || !salt || !keyHex) {
    return false;
  }

  const storedKey = Buffer.from(keyHex, "hex");
  if (storedKey.length !== DERIVED_KEY_LENGTH_BYTES) {
    return false;
  }

  const derivedKey = (await scrypt(plainPassword, salt, DERIVED_KEY_LENGTH_BYTES)) as Buffer;
  return timingSafeEqual(derivedKey, storedKey);
}
