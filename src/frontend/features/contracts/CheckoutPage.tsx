"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type { ContractDetail } from "@/shared/types/contract.types";
import { localDate } from "@/shared/utils/date";
import { Alert } from "@/frontend/components/ui/Alert";
import { MoveOutForm } from "@/frontend/features/assignments/MoveOutForm";
import { ArrowLeftIcon } from "@/frontend/lib/icons";

// The Move out form of Room Assignments, opened from the contract.
export function CheckoutPage({ contract }: { contract: ContractDetail }) {
  const t = useTranslations();
  const router = useRouter();
  const [saved, setSaved] = useState<"conSaved" | "conDemoSaved" | null>(null);
  const base = `/${useLocale()}/contracts/${encodeURIComponent(contract.id)}`;
  if (saved)
    return (
      <div className="grid gap-5">
        <Alert tone="success">{t(saved)}</Alert>
        <div>
          <Link className="btn btn-primary" href={base}>
            {t("conTitle", { reference: contract.reference })}
          </Link>
        </div>
      </div>
    );
  return (
    <div className="mx-auto grid w-full max-w-xl grid-cols-[minmax(0,1fr)] gap-5">
      <div>
        <Link
          className="link inline-flex min-h-9 items-center gap-1 text-sm text-secondary-text no-underline hover:underline khmer-safe"
          href={base}
        >
          <ArrowLeftIcon aria-hidden="true" className="size-4" />
          {t("conBack")}
        </Link>
        <h1 className="break-words text-2xl font-semibold khmer-safe">
          {t("conCheckoutTitle", { reference: contract.reference })}
        </h1>
        <p className="mt-1 text-sm text-secondary-text khmer-safe">
          {contract.tenant} · {contract.property} — {contract.room}
        </p>
      </div>
      {contract.sample && <Alert tone="info">{t("conSample")}</Alert>}
      <div className="panel p-4 sm:p-6">
        <MoveOutForm
          contract={contract}
          today={localDate()}
          onCancel={() => router.push(base)}
          onSaved={({ sample }) =>
            setSaved(sample ? "conDemoSaved" : "conSaved")
          }
        />
      </div>
    </div>
  );
}
