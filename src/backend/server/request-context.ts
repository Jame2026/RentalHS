import { AsyncLocalStorage } from "node:async_hooks";

// Stores the active Web Request while an Express route handler executes so
// shared auth helpers can read session cookies without Next.js headers().
export const requestContext = new AsyncLocalStorage<Request>();

export const currentRequest = () => requestContext.getStore();

// The client address Express worked out under the trusted proxy settings. A
// Web Request has no such field, and a header could be forged by the client.
const addresses = new WeakMap<Request, string>();
export function setClientAddress(request: Request, address?: string) {
  if (address) addresses.set(request, address);
}
export function clientAddress() {
  const request = currentRequest();
  return request ? (addresses.get(request) ?? null) : null;
}

// Concurrent loaders can share a pending lookup, but only for this request.
export function oncePerRequest<T>(load: () => Promise<T>) {
  const pending = new WeakMap<Request, Promise<T>>();
  return () => {
    const request = currentRequest();
    if (!request) return load();
    const existing = pending.get(request);
    if (existing) return existing;
    const result = load();
    pending.set(request, result);
    return result;
  };
}
