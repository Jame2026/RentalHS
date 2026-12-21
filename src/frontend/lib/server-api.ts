import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import type { Session } from "next-auth";
import type {
  AccountProfile,
  NotificationItem,
} from "@/shared/types/dashboard.types";
import type { ApiError, ApiErrorCode } from "@/shared/types/api.types";

export class ApiReadError extends Error {
  constructor(readonly code: ApiErrorCode) {
    super(code);
  }
}

// The origin comes exclusively from server configuration. Never redirect cookies.
export async function readApi<T>(
  path: string,
  query: Record<string, string | number | undefined> = {},
): Promise<T> {
  const origin = (process.env.API_URL ?? "http://127.0.0.1:4000").replace(
    /\/+$/,
    "",
  );
  const url = new URL(origin + "/api/v1/" + path);
  for (const [name, value] of Object.entries(query)) {
    if (value !== undefined && value !== "")
      url.searchParams.set(name, String(value));
  }
  const cookie = (await headers()).get("cookie");
  const response = await fetch(url, {
    headers: cookie ? { cookie } : {},
    cache: "no-store",
    redirect: "error",
  });
  if (response.status === 401) redirect(`/${await getLocale()}/login`);
  if (!response.ok) {
    const failure: ApiError = await response.json();
    throw new ApiReadError(failure.error);
  }
  return response.json();
}

export const getViewer = () =>
  readApi<{
    session: Session | null;
    demo: boolean;
    profile: AccountProfile | null;
    notifications: NotificationItem[];
  }>("viewer");
