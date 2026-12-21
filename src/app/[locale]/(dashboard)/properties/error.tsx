"use client";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";

export default function LoadError({ retry }: { retry: () => void }) {
  const t = useTranslations();
  return (
    <Alert>
      <span className="khmer-safe">{t("propLoadError")}</span>
      <Button className="btn-sm" onClick={() => retry()}>
        {t("depRetry")}
      </Button>
    </Alert>
  );
}
