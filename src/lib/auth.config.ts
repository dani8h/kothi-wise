import type { NextAuthConfig } from "next-auth";

/**
 * Base config with no database adapter and no providers, so it can be loaded
 * in the Edge middleware runtime. The full config in `auth.ts` builds on it.
 */
export const authConfig = {
  trustHost: true,
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 30,
  },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user?.id) token.id = user.id;
      return token;
    },
    session({ session, token }) {
      const id = typeof token.id === "string" ? token.id : token.sub;
      if (id) session.user.id = id;
      return session;
    },
  },
} satisfies NextAuthConfig;
