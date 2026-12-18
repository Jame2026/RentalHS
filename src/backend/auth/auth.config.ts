import type { NextAuthConfig } from "next-auth";
import GitHub from "next-auth/providers/github";
import { env } from "../config/env";
export const authConfig = {
  providers: [GitHub],
  callbacks: {
    signIn: ({ account }) =>
      !!env.ownerGithubId &&
      account?.provider === "github" &&
      account.providerAccountId === env.ownerGithubId,
  },
} satisfies NextAuthConfig;
