"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";

export type ReportFailure = "denied" | "filters" | "dates" | "failed";

export function ReportProblem({ problem }: { problem: ReportFailure }) {
  const t = useTranslations();
  const router = useRouter();
  const pathname = usePathname();
  return (
    <Alert>
      <span className="khmer-safe">{t("repProblem_" + problem)}</span>
      {problem === "failed" && (
        <Button className="btn-sm" onClick={() => router.refresh()}>
          {t("depRetry")}
        </Button>
      )}
      {(problem === "filters" || problem === "dates") && (
        <Link className="btn btn-sm" href={pathname}>
          {t("repClear")}
        </Link>
      )}
    </Alert>
  );
}
