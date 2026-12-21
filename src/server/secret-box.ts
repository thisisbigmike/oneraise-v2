import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * AES-256-GCM for values the app must read back but that should never sit in
 * the database in readable form: creators' payout details and two-factor
 * secrets. A database dump without the key shows only ciphertext.
 *
 * The key is ONERAISE_ENCRYPTION_KEY, 32 random bytes in base64, set per
 * Vercel environment (Preview and Development share one, because they share
 * the oneraise-dev database). Losing it makes everything sealed with it
 * unreadable, so it is never rotated without re-sealing first.
 *
 * Sealed values are `v1.<iv>.<tag>.<ciphertext>`, each part base64url.
 */

const PREFIX = "v1.";

function key(): Buffer {
  const raw = process.env.ONERAISE_ENCRYPTION_KEY;
  const k = raw ? Buffer.from(raw, "base64") : null;
  if (!k || k.length !== 32) {
    throw new Error("ONERAISE_ENCRYPTION_KEY must be 32 bytes, base64-encoded. Run `vercel env pull .env.local`.");
  }
  return k;
}

export function isSealed(value: string): boolean {
  return value.startsWith(PREFIX);
}

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return PREFIX + [iv, cipher.getAuthTag(), body].map((b) => b.toString("base64url")).join(".");
}

export function unseal(sealed: string): string {
  const [iv, tag, body] = sealed.slice(PREFIX.length).split(".").map((p) => Buffer.from(p, "base64url"));
  if (!isSealed(sealed) || !iv || !tag || !body) throw new Error("Not a sealed value.");
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(body), decipher.final()]).toString("utf8");
}
