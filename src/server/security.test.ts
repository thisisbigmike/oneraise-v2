import { randomBytes } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { base32Decode, base32Encode, hotp, otpauthUri, totpStep, verifyTotp } from "./totp";
import { isSealed, seal, unseal } from "./secret-box";
import { hashPassword, passwordProblem, verifyPassword } from "./password";

describe("TOTP", () => {
  // RFC 6238 appendix B, SHA-1 with the 20-byte seed "12345678901234567890" (6-digit tails of its 8-digit codes).
  const seed = Buffer.from("12345678901234567890");
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ])("matches the RFC 6238 vector at t=%i", (seconds, code) => {
    expect(hotp(seed, Math.floor(seconds / 30))).toBe(code);
  });

  it("round-trips base32", () => {
    expect(base32Encode(seed)).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
    expect(base32Decode("gezd gnbv gy3t qojq gezd gnbv gy3t qojq").equals(seed)).toBe(true);
  });

  const secret = base32Encode(seed);
  const now = 1_111_111_111_000;
  const code = hotp(seed, totpStep(now));

  it("accepts the current code and one step of drift either way", () => {
    expect(verifyTotp(secret, code, null, now)).toBe(totpStep(now));
    expect(verifyTotp(secret, code, null, now + 30_000)).not.toBeNull();
    expect(verifyTotp(secret, code, null, now - 30_000)).not.toBeNull();
    expect(verifyTotp(secret, code, null, now + 90_000)).toBeNull();
  });

  it("refuses a code from a step already used", () => {
    expect(verifyTotp(secret, code, totpStep(now), now)).toBeNull();
  });

  it("refuses wrong or malformed codes", () => {
    expect(verifyTotp(secret, "000000", null, now)).toBeNull();
    expect(verifyTotp(secret, "12345", null, now)).toBeNull();
    expect(verifyTotp(secret, "", null, now)).toBeNull();
  });

  it("builds the otpauth link authenticator apps scan", () => {
    expect(otpauthUri(secret, "a@b.org")).toBe(`otpauth://totp/OneRaise%3Aa%40b.org?secret=${secret}&issuer=OneRaise&algorithm=SHA1&digits=6&period=30`);
  });
});

describe("secret-box", () => {
  beforeAll(() => {
    process.env.ONERAISE_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  });

  it("seals and unseals, and the sealed text doesn't contain the secret", () => {
    const sealed = seal("account 0123456789");
    expect(isSealed(sealed)).toBe(true);
    expect(sealed).not.toContain("0123456789");
    expect(unseal(sealed)).toBe("account 0123456789");
  });

  it("uses a fresh nonce every time", () => {
    expect(seal("same")).not.toBe(seal("same"));
  });

  it("rejects a tampered value", () => {
    const sealed = seal("payout details");
    const tampered = sealed.slice(0, -2) + (sealed.endsWith("A") ? "B" : "A") + sealed.slice(-1);
    expect(() => unseal(tampered)).toThrow();
  });

  it("can't be opened with another key", () => {
    const sealed = seal("payout details");
    process.env.ONERAISE_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    expect(() => unseal(sealed)).toThrow();
  });

  it("refuses a missing or short key", () => {
    process.env.ONERAISE_ENCRYPTION_KEY = randomBytes(16).toString("base64");
    expect(() => seal("x")).toThrow(/32 bytes/);
  });
});

describe("passwords", () => {
  it("verifies the right password and nothing else", () => {
    const stored = hashPassword("correct-horse-9!");
    expect(verifyPassword("correct-horse-9!", stored)).toBe(true);
    expect(verifyPassword("correct-horse-9?", stored)).toBe(false);
    expect(verifyPassword("anything", "not-a-hash")).toBe(false);
  });

  it("salts every hash", () => {
    expect(hashPassword("same-password-1!")).not.toBe(hashPassword("same-password-1!"));
  });

  it("enforces the advertised rules", () => {
    expect(passwordProblem("short1!")).toMatch(/12 characters/);
    expect(passwordProblem("no-digits-here!")).toMatch(/number/);
    expect(passwordProblem("nospecials12345")).toMatch(/special/);
    expect(passwordProblem("long-enough-1!")).toBeNull();
  });
});
