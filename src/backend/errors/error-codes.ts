export const errorStatus = {
  INVALID_INPUT: 400,
  FORBIDDEN: 403,
  CONFLICT: 409,
  UNSUPPORTED_MEDIA: 415,
  TOO_MANY_REQUESTS: 429,
  INTERNAL: 500,
} as const;
export type ErrorCode = keyof typeof errorStatus;
