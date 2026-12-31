import type { Session } from "next-auth";
import { NextRequest } from "next/server";
import { application } from "../config/application";
import { handlers } from "../modules/auth";
import {
  currentRequest,
  identifyUser,
  oncePerRequest,
} from "../server/request-context";

async function sessionFromRequest(request: Request): Promise<Session | null> {
  const cookie = request.headers.get("cookie");
  if (!cookie) return null;
  const sessionUrl = new URL("/api/auth/session", request.url);
  const response = await handlers.GET(
    new NextRequest(sessionUrl, {
      method: "GET",
      headers: {
        cookie,
        host: request.headers.get("host") ?? sessionUrl.host,
      },
    }),
  );
  if (!response.ok) return null;
  const data = (await response.json()) as Session | null;
  return data?.user?.id ? data : null;
}

export const getAccountSession = oncePerRequest(
  async function getAccountSession(): Promise<Session | null> {
    if (application.demo) return null;
    const request = currentRequest();
    if (!request) return null;
    const session = await sessionFromRequest(request);
    if (session?.user?.id) identifyUser(session.user.id);
    return session;
  },
);
