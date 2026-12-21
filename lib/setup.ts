import { createHash, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

const MIN_SETUP_CODE_LENGTH = 16;

/**
 * First-time setup is open only while SETUP_CODE is configured and no Trademaster
 * has a password yet. After that, new accounts come from the team page.
 */
export async function isSetupOpen(): Promise<boolean> {
  if ((process.env.SETUP_CODE ?? "").length < MIN_SETUP_CODE_LENGTH) {
    return false;
  }

  return (await prisma.user.count({ where: { role: "TRADEMASTER", password: { not: null } } })) === 0;
}

export function isSetupCode(value: string): boolean {
  const digest = (text: string) => createHash("sha256").update(text).digest();
  const expected = process.env.SETUP_CODE ?? "";
  return expected.length >= MIN_SETUP_CODE_LENGTH && timingSafeEqual(digest(value), digest(expected));
}
