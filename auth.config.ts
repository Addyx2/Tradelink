import type { NextAuthConfig } from "next-auth";

/** Settings shared with middleware.ts, which runs on the edge and cannot load Prisma. */
export const authConfig = {
  session: {
    strategy: "jwt",
    maxAge: 7 * 24 * 60 * 60,
  },
  pages: {
    signIn: "/sign-in",
  },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sessionVersion = user.sessionVersion;
      }

      return token;
    },
    // The token only identifies the user. Role and organization are read from the
    // database on each request, in lib/auth.ts.
    session({ session, token }) {
      session.user.id = token.sub ?? "";
      session.user.sessionVersion = typeof token.sessionVersion === "number" ? token.sessionVersion : undefined;
      return session;
    },
  },
} satisfies NextAuthConfig;
