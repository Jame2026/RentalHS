import type { ApiErrorCode } from "@/shared/types/api.types";

export class UserApiError extends Error {
  constructor(readonly code: ApiErrorCode | "NETWORK") {
    super(code);
  }
}

// Calls the users API and returns the JSON body, or null for 204.
export async function callUsers<T = unknown>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/v1/users" + path, {
      cache: "no-store",
      ...init,
    });
  } catch {
    throw new UserApiError("NETWORK");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new UserApiError(body?.error ?? "INTERNAL");
  }
  return (response.status === 204 ? null : await response.json()) as T;
}

export const postJson = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

// The message for a failed action. CONFLICT means different things per action.
export function errorMessage(
  error: unknown,
  conflict: "usrErrEmailTaken" | "usrErrLastSuper" | "usrErrState",
  invalid: "usrErrPhoto" | "usrErrGeneric" = "usrErrGeneric",
) {
  const code = error instanceof UserApiError ? error.code : "INTERNAL";
  switch (code) {
    case "CONFLICT":
      return conflict;
    case "FORBIDDEN":
      return "usrErrForbidden";
    case "TOO_MANY_REQUESTS":
      return "usrErrRate";
    case "NOT_FOUND":
      return "usrErrState";
    case "INVALID_INPUT":
    case "UNSUPPORTED_MEDIA":
      return invalid;
    default:
      return "usrErrGeneric";
  }
}
