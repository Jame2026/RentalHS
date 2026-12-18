export type ApiErrorCode =
  | "INVALID_INPUT"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "UNSUPPORTED_MEDIA"
  | "TOO_MANY_REQUESTS"
  | "INTERNAL";
export type ApiError = { error: ApiErrorCode };
// Successful JSON endpoints return the resource directly.
export type ApiResponse<T> = T | ApiError;
