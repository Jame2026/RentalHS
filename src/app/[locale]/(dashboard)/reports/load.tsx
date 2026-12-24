import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { ReportProblem } from "@/frontend/features/reports/ReportProblem";

// Reads from the API, or says what went wrong and what to do about it.
export async function load<T>(
  path: string,
  query?: Record<string, string>,
): Promise<{ data: T } | { problem: ReactNode }> {
  try {
    return { data: await readApi<T>(path, query) };
  } catch (error) {
    if (error instanceof ApiReadError) {
      if (error.code === "NOT_FOUND") notFound();
      if (error.code === "FORBIDDEN")
        return { problem: <ReportProblem problem="denied" /> };
      if (error.code === "INVALID_INPUT") {
        const { from, to } = query ?? {};
        const crossed = !!from && !!to && from > to;
        return {
          problem: <ReportProblem problem={crossed ? "dates" : "filters"} />,
        };
      }
      return { problem: <ReportProblem problem="failed" /> };
    }
    // fetch fails with a TypeError when the API cannot be reached.
    if (error instanceof TypeError)
      return { problem: <ReportProblem problem="failed" /> };
    throw error;
  }
}
