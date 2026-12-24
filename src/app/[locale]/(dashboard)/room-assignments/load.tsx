import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { LoadProblem } from "@/frontend/features/assignments/LoadProblem";

// Reads from the API, or says what went wrong with a way to try again.
export async function load<T>(
  path: string,
  query: Record<string, string | undefined>,
): Promise<{ data: T } | { problem: ReactNode }> {
  try {
    return { data: await readApi<T>(path, query) };
  } catch (error) {
    if (error instanceof ApiReadError) {
      if (error.code === "NOT_FOUND") notFound();
      return { problem: <LoadProblem denied={error.code === "FORBIDDEN"} /> };
    }
    // fetch fails with a TypeError when the API cannot be reached.
    if (error instanceof TypeError)
      return { problem: <LoadProblem denied={false} /> };
    throw error;
  }
}

type Params = Record<string, string | string[] | undefined>;
export const pick = (params: Params, key: string, length = 80) => {
  const value = params[key];
  return typeof value === "string" && value
    ? value.slice(0, length)
    : undefined;
};
