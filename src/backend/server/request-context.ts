import { AsyncLocalStorage } from "node:async_hooks";

// Stores the active Web Request while an Express route handler executes so
// shared auth helpers can read session cookies without Next.js headers().
export const requestContext = new AsyncLocalStorage<Request>();

export const currentRequest = () => requestContext.getStore();
