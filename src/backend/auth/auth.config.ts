import { authSchema } from "@/shared/schemas/auth.schema";
import type { NextAuthConfig } from "next-auth";
import Apple from "next-auth/providers/apple";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import Credentials from "next-auth/providers/credentials";
import { configuredProviders, env } from "../config/env";
import { application } from "../config/application";
import { ownerPrisma } from "../database/prisma";
import { logAuthActivity } from "../modules/audit-logs/activity.service";
import {
  activeSession,
  passwordSignIn,
  signOutSession,
  startSession,
} from "../modules/auth/session.service";
import { linkedUser, matchSocialAccount } from "../modules/auth/social.service";
import { rememberedSeconds, throttle } from "../modules/auth/security";

const configured = configuredProviders();

export const authConfig = {
  // The longest cookie. The session row ends an ordinary sign-in sooner.
  session: { strategy: "jwt", maxAge: rememberedSeconds },
  // Redirects to the login page in the visitor's language, with ?error=.
  pages: { signIn: "/login", error: "/login" },
  providers: [
    GitHub,
    ...(configured.google ? [Google] : []),
    ...(configured.apple ? [Apple] : []),
    Credentials({
      credentials: {
        email: { type: "email" },
        password: { type: "password" },
        remember: { type: "checkbox" },
      },
      authorize: passwordSignIn,
    }),
  ],
  callbacks: {
    async signIn({ account, user, profile }) {
      if (application.demo) return false;
      if (account?.provider === "credentials")
        return "sid" in user && typeof user.sid === "string";
      if (account?.provider === "google" || account?.provider === "apple")
        return !!(await matchSocialAccount(account, profile));
      const result = authSchema.safeParse(account);
      if (
        !result.success ||
        result.data.providerAccountId !== env.ownerGithubId
      )
        return false;
      if (!(await throttle("github", application.ownerId, 20, 600)))
        return false;
      return !!(await ownerPrisma.user.findFirst({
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
      } else if (
        account?.provider === "google" ||
        account?.provider === "apple"
      ) {
        const userId = await linkedUser(account);
        const started = userId ? await startSession(userId) : null;
        if (!started) return null;
        // Replace the provider's own ID, name, address and picture.
        token.sub = started.id;
        token.name = started.name;
        token.email = started.email;
        token.picture = null;
        token.sid = started.sid;
      } else if (account?.provider === "credentials" && user && "sid" in user) {
        token.sid = user.sid;
      }
      if (typeof token.sid !== "string" || !token.sub) return null;
      if (token.githubId !== undefined && token.githubId !== env.ownerGithubId)
        return null;
      const record = await activeSession(token.sid, token.sub);
      if (!record) return null;
      // Only the initial callback has an account. The subject is now the local user ID.
      if (account)
        await logAuthActivity(ownerPrisma, {
          action: "auth.sign_in",
          matchedUserId: token.sub,
        });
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
      if (
        "token" in event &&
        typeof event.token?.sid === "string" &&
        event.token.sub
      )
        await signOutSession(event.token.sid, event.token.sub);
    },
  },
  // Never log provider payloads, passwords or session values.
  logger: {
    error(error) {
      console.error({ event: "auth", type: error.name });
    },
  },
} satisfies NextAuthConfig;
