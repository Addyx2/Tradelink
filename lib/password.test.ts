import { describe, expect, it } from "vitest";
import { getPasswordProblem, hashPassword, verifyPassword } from "./password";

describe("passwords", () => {
  it("accepts only the password that was hashed", async () => {
    const hash = await hashPassword("a long enough password");
    expect(hash).not.toContain("password");
    expect(await verifyPassword("a long enough password", hash)).toBe(true);
    expect(await verifyPassword("a long enough passwore", hash)).toBe(false);
  });

  it("never matches an account without a usable hash", async () => {
    for (const stored of [null, undefined, "", "scrypt::", "plain-text"]) {
      expect(await verifyPassword("", stored)).toBe(false);
      expect(await verifyPassword("plain-text", stored)).toBe(false);
    }
  });

  it("rejects passwords that are too short or too long", () => {
    expect(getPasswordProblem("short")).toMatch(/at least/);
    expect(getPasswordProblem("x".repeat(201))).toMatch(/at most/);
    expect(getPasswordProblem("a long enough password")).toBeNull();
  });
});
