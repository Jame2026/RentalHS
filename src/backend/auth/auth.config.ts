import { authSchema } from "@/shared/schemas/auth.schema";
import type { NextAuthConfig } from "next-auth";
import GitHub from "next-auth/providers/github";
import { env } from "../config/env";
export const authConfig = {
  providers: [GitHub],
  callbacks: {
    signIn: ({ account }) => {
      const result = authSchema.safeParse(account);
      return (
        result.success && result.data.providerAccountId === env.ownerGithubId
      );
    },
  },
} satisfies NextAuthConfig;
