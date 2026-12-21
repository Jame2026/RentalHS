import { cache } from "react";
import type { Session } from "next-auth";
import { application } from "../config/application";
import { auth, handlers } from "../modules/auth";
import { currentRequest } from "../server/request-context";

async function sessionFromRequest(request: Request): Promise<Session | null> {
  const cookie = request.headers.get("cookie");
  if (!cookie) return null;
  const sessionUrl = new URL("/api/auth/session", request.url);
  const response = await handlers.GET(
    new Request(sessionUrl, {
      method: "GET",
      headers: {
        cookie,
        host: request.headers.get("host") ?? sessionUrl.host,
      },
    }) as never,
  );
  if (!response.ok) return null;
  const data = (await response.json()) as Session | null;
  return data?.user?.id ? data : null;
}

// Any active account may sign in. Data access is limited by memberships.
export const getAccountSession = cache(async function getAccountSession(): Promise<Session | null> {
  if (application.demo) return null;
  const request = currentRequest();
  if (request) return sessionFromRequest(request);
  return auth();
});
