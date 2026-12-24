import { AsyncLocalStorage } from "node:async_hooks";

export const requestContext = new AsyncLocalStorage<Request>();

export const currentRequest = () => requestContext.getStore();

const addresses = new WeakMap<Request, string>();
export function setClientAddress(request: Request, address?: string) {
  if (address) addresses.set(request, address);
}
export function clientAddress() {
  const request = currentRequest();
  return request ? (addresses.get(request) ?? null) : null;
}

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
