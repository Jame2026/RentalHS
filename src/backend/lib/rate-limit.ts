// Process-local fixed window for a single operation. Share one instance per operation.
export function createRateLimit(limit: number, windowMs: number) {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    !Number.isFinite(windowMs) ||
    windowMs <= 0
  )
    throw new RangeError();
  let resetAt = 0;
  let used = 0;
  return (now = Date.now()) => {
    if (now >= resetAt) {
      resetAt = now + windowMs;
      used = 0;
    }
    if (used >= limit) return false;
    used++;
    return true;
  };
}
