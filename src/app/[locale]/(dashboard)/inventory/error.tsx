"use client";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";

export default function Error({ reset }: { reset: () => void }) {
  const t = useTranslations();
  return (
    <div className="grid gap-4">
      <Alert>{t("invErrorGeneric")}</Alert>
      <div>
        <Button className="btn-outline" onClick={reset}>
          {t("invReset")}
        </Button>
      </div>
    </div>
  );
}
