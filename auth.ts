import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "@/auth.config";
import { verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";

const MAX_FAILED_SIGN_INS = 10;
const LOCK_MS = 15 * 60 * 1000;

async function recordFailedSignIn(userId: string) {
  const { failedSignIns } = await prisma.user.update({
    where: { id: userId },
    data: { failedSignIns: { increment: 1 } },
    select: { failedSignIns: true },
  });

  if (failedSignIns >= MAX_FAILED_SIGN_INS) {
    await prisma.user.update({
      where: { id: userId },
      data: { failedSignIns: 0, lockedUntil: new Date(Date.now() + LOCK_MS) },
    });
  }
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize({ email, password }) {
        if (typeof email !== "string" || typeof password !== "string") {
          return null;
        }

        const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
        const passwordMatches = await verifyPassword(password, user?.password);

        if (!user || user.disabledAt || (user.lockedUntil && user.lockedUntil > new Date())) {
          return null;
        }

        if (!passwordMatches) {
          await recordFailedSignIn(user.id);
          return null;
        }

        await prisma.user.update({ where: { id: user.id }, data: { failedSignIns: 0, lockedUntil: null } });
        return { id: user.id, sessionVersion: user.sessionVersion };
      },
    }),
  ],
});
