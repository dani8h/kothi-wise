import { DrizzleAdapter } from "@auth/drizzle-adapter";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Google from "next-auth/providers/google";
import { db } from "@/db";
import { accounts, sessions, users, verificationTokens } from "@/db/schema";
import { services } from "@/server";
import { authConfig } from "./auth.config";
import { loginSchema } from "./validators";

/** The Google button is only rendered when OAuth credentials are configured. */
export const googleEnabled = Boolean(
  process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET,
);

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  // Auth.js's own persistence (OAuth accounts, linked users). The adapter is
  // itself a repository that Auth.js defines, so it talks to Drizzle directly;
  // our own code goes through `services`.
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: accounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers: [
    Credentials({
      id: "credentials",
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(raw) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;

        const { email, password } = parsed.data;
        return services.users.verifyCredentials(email, password);
      },
    }),
    ...(googleEnabled
      ? [
          Google({
            // Google verifies email ownership, so linking a Google login to an
            // existing account with the same address is safe here.
            allowDangerousEmailAccountLinking: true,
          }),
        ]
      : []),
  ],
});
