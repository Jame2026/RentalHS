"use client";
import { useTranslations } from "next-intl";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { contractErrorKey } from "../api/contracts.api";

// The error and the two buttons that end every contract form.
export function FormEnd({
  error,
  conflict,
  pending,
  disabled = false,
  submitLabel,
  onClose,
}: {
  error: Error | null;
  // What a 409 means for this form.
  conflict?: string;
  pending: boolean;
  disabled?: boolean;
  submitLabel: string;
  onClose: () => void;
}) {
  const t = useTranslations();
  return (
    <>
      {error && <Alert>{t(contractErrorKey(error, conflict))}</Alert>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button disabled={pending} onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button
          type="submit"
          className="btn-primary"
          disabled={pending || disabled}
        >
          {submitLabel}
        </Button>
      </div>
    </>
  );
}
