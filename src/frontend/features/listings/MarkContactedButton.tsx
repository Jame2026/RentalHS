"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { apiClient } from "@/frontend/lib/api-client";

export function MarkContactedButton({ id }: { id: string }) {
  const t = useTranslations();
  const router = useRouter();
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");

  async function mark() {
    setState("saving");
    try {
      await apiClient(
        `/api/v1/listings/inquiries/${encodeURIComponent(id)}`,
        { status: "contacted" },
        "PATCH",
      );
      // Reloads the list and the bell count.
      router.refresh();
    } catch {
      setState("failed");
    }
  }

  return (
    <div className="grid gap-1">
      <button
        type="button"
        className="btn btn-sm btn-outline whitespace-nowrap"
        disabled={state === "saving"}
        onClick={mark}
      >
        {t("inqMarkContacted")}
      </button>
      {state === "failed" && (
        <p role="alert" className="text-xs text-error-text">
          {t("inqMarkFailed")}
        </p>
      )}
    </div>
  );
}
