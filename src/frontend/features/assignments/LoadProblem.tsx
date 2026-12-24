"use client";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";

export function LoadProblem({ denied }: { denied: boolean }) {
  const t = useTranslations();
  const router = useRouter();
  return (
    <Alert>
      <span className="khmer-safe">
        {t(denied ? "asnDenied" : "asnLoadError")}
      </span>
      {!denied && (
        <Button className="btn-sm" onClick={() => router.refresh()}>
          {t("depRetry")}
        </Button>
      )}
    </Alert>
  );
}
