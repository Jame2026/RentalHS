export type ApiErrorCode =
  | "INVALID_INPUT"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  // Why a room cannot be given to a tenant.
  | "ROOM_OCCUPIED"
  | "ROOM_MAINTENANCE"
  | "ROOM_TOO_SMALL"
  | "UNSUPPORTED_MEDIA"
  | "TOO_MANY_REQUESTS"
  | "INTERNAL";
export type ApiError = { error: ApiErrorCode };
