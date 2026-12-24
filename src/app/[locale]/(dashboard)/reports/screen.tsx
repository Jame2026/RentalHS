import { ReportsPage } from "@/frontend/features/reports/ReportsPage";
import type { ReportCard } from "@/shared/types/report.types";
import { load } from "./load";

export default async function Page() {
  const result = await load<{ reports: ReportCard[] }>("reports");
  if ("problem" in result) return result.problem;
  return <ReportsPage reports={result.data.reports} />;
}
