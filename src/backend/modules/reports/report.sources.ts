import { demoReportKey } from "@/shared/constants/reports";
import type { ReportSource } from "./report.query";
import { sampleReport } from "./report.sample";

export const reportSources: Record<string, ReportSource> = {
  [demoReportKey]: sampleReport,
};
