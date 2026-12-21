import { createHash, randomBytes } from "node:crypto";
import { hashPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

const LINK_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;
const IDENTIFIER_PREFIX = "set-password:";

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Creates a one-time link for a user to set a password, replacing any earlier link. */
export async function createPasswordLink(userId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const identifier = `${IDENTIFIER_PREFIX}${userId}`;

  await prisma.$transaction([
    prisma.verificationToken.deleteMany({ where: { identifier } }),
    prisma.verificationToken.create({
      data: { identifier, token: hashToken(token), expires: new Date(Date.now() + LINK_LIFETIME_MS) },
    }),
  ]);

  return `/set-password?token=${token}`;
}

export async function getPasswordLinkUser(token: string) {
  const record = await prisma.verificationToken.findUnique({ where: { token: hashToken(token) } });

  if (!record || record.expires < new Date() || !record.identifier.startsWith(IDENTIFIER_PREFIX)) {
    return null;
  }

  return prisma.user.findFirst({
    where: { id: record.identifier.slice(IDENTIFIER_PREFIX.length), disabledAt: null },
    select: { id: true, name: true, email: true },
  });
}

/** Sets the password and uses up the link. Returns false if the link is no longer valid. */
export async function setPasswordFromLink(token: string, password: string): Promise<boolean> {
  const user = await getPasswordLinkUser(token);

  if (!user) {
    return false;
  }

  const passwordHash = await hashPassword(password);

  return prisma.$transaction(async (tx) => {
    const used = await tx.verificationToken.deleteMany({ where: { token: hashToken(token), expires: { gt: new Date() } } });

    if (used.count !== 1) {
      return false;
    }

    await tx.user.update({
      where: { id: user.id },
      data: { password: passwordHash, sessionVersion: { increment: 1 }, failedSignIns: 0, lockedUntil: null },
    });
    return true;
  });
}
