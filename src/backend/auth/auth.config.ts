import { authSchema } from "@/shared/schemas/auth.schema";
import type { NextAuthConfig } from "next-auth";
import GitHub from "next-auth/providers/github";
import Credentials from "next-auth/providers/credentials";
import { env } from "../config/env";
import { application } from "../config/application";
import { prisma } from "../database/prisma";
import {
  activeSession,
  passwordSignIn,
  signOutSession,
  startSession,
} from "../modules/auth/session.service";
import { sessionSeconds, throttle } from "../modules/auth/security";

export const authConfig = {
  session: { strategy: "jwt", maxAge: sessionSeconds },
  providers: [
    GitHub,
    Credentials({
      credentials: { email: { type: "email" }, password: { type: "password" } },
      authorize: passwordSignIn,
    }),
  ],
  callbacks: {
    async signIn({ account, user }) {
      if (application.demo) return false;
      if (account?.provider === "credentials")
        return "sid" in user && typeof user.sid === "string";
      const result = authSchema.safeParse(account);
      if (
        !result.success ||
        result.data.providerAccountId !== env.ownerGithubId
      )
        return false;
      if (!(await throttle("github", application.ownerId, 20, 600)))
        return false;
      return !!(await prisma.user.findFirst({
        where: { id: application.ownerId, disabledAt: null },
        select: { id: true },
      }));
    },
    async jwt({ token, user, account }) {
      if (application.demo) return null;
      if (account?.provider === "github") {
        const owner = await startSession(application.ownerId);
        if (!owner) return null;
        token.sub = owner.id;
        token.sid = owner.sid;
        token.githubId = account.providerAccountId;
      } else if (account?.provider === "credentials" && user && "sid" in user) {
        token.sid = user.sid;
      }
      if (typeof token.sid !== "string" || !token.sub) return null;
      if (token.githubId !== undefined && token.githubId !== env.ownerGithubId)
        return null;
      const record = await activeSession(token.sid, token.sub);
      if (!record) return null;
      token.absoluteExpiry = record.expires.toISOString();
      return token;
    },
    session({ session, token }) {
      session.user.id = token.sub!;
      return { ...session, expires: String(token.absoluteExpiry) };
    },
  },
  events: {
    async signOut(event) {
      if ("token" in event && typeof event.token?.sid === "string")
        await signOutSession(event.token.sid);
    },
  },
  // Never log provider payloads, passwords or session values.
  logger: {
    error(error) {
      console.error({ event: "auth", type: error.name });
    },
  },
} satisfies NextAuthConfig;
