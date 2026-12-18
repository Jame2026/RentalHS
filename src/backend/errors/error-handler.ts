import type { ApiError } from "@/shared/types/api.types";
import { AppError } from "./app-error";
import { errorStatus } from "./error-codes";
import { logger } from "../lib/logger";
export async function handleRequest(run: () => Promise<Response>) {
  try {
    return await run();
  } catch (error) {
    if (!(error instanceof AppError)) logger.error("Request failed", error);
    const code = error instanceof AppError ? error.code : "INTERNAL";
    return Response.json({ error: code } satisfies ApiError, {
      status: errorStatus[code],
    });
  }
}
