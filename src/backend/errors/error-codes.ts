import type { ApiErrorCode } from "@/shared/types/api.types";
export const errorStatus = {
  INVALID_INPUT: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  ROOM_OCCUPIED: 409,
  ROOM_MAINTENANCE: 409,
  ROOM_TOO_SMALL: 409,
  UNSUPPORTED_MEDIA: 415,
  TOO_MANY_REQUESTS: 429,
  INTERNAL: 500,
} as const satisfies Record<ApiErrorCode, number>;
export type ErrorCode = keyof typeof errorStatus;
