"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type {
  ContractActionResult,
  ContractDetail,
} from "@/shared/types/contract.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { Dropdown, dropdownItem } from "@/frontend/components/ui/Dropdown";
import {
  ArrowLeftIcon,
  ArrowPathIcon,
  ArrowRightStartOnRectangleIcon,
  DocumentCurrencyDollarIcon,
  EllipsisVerticalIcon,
  EnvelopeIcon,
  PrinterIcon,
} from "@/frontend/lib/icons";
import { AgreementCard } from "./components/AgreementCard";
import { ContractTermsModal } from "./components/ContractTermsModal";
import { DepositCard } from "./components/DepositCard";
import { DetailsCard } from "./components/DetailsCard";
import { EmailAgreementModal } from "./components/EmailAgreementModal";
import { NewInvoiceModal } from "./components/NewInvoiceModal";
import { OccupantsCard } from "./components/OccupantsCard";

type Dialog = "edit" | "email" | "invoice" | "renew";

export function ContractPage({ contract }: { contract: ContractDetail }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState("");
  const { can, emailBlock, tenantEmail } = contract;
  const base = `/${locale}/contracts/${encodeURIComponent(contract.id)}`;

  const open = (next: Dialog) => {
    setNotice("");
    setDialog(next);
  };
  const close = () => setDialog(null);
  function finish(sample: boolean, message: string) {
    close();
    setNotice(t(sample ? "conDemoSaved" : message));
    startTransition(() => router.refresh());
  }
  // Used as a mutation callback, which passes more than the result.
  const saved = (result: ContractActionResult) =>
    finish(result.sample, "conSaved");

  const icon = { "aria-hidden": true, className: "size-4" };
  // The same quiet actions as buttons on a wide screen and a menu on a phone.
  const quiet = (className: string, done?: () => void) => (
    <>
      <a
        className={className}
        href={`${base}/agreement/print`}
        target="_blank"
        rel="noopener noreferrer"
        onClick={done}
      >
        <PrinterIcon {...icon} />
        {t("conPrint")}
      </a>
      {can.manage && (
        <button
          type="button"
          className={className}
          disabled={!!emailBlock}
          aria-describedby={emailBlock ? "email-block" : undefined}
          onClick={() => {
            done?.();
            open("email");
          }}
        >
          <EnvelopeIcon {...icon} />
          {t("conEmail")}
        </button>
      )}
      {can.invoice && (
        <button
          type="button"
          className={className}
          onClick={() => {
            done?.();
            open("invoice");
          }}
        >
          <DocumentCurrencyDollarIcon {...icon} />
          {t("conNewInvoice")}
        </button>
      )}
    </>
  );

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-5" aria-busy={pending}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <Link
            className="link inline-flex min-h-9 items-center gap-1 text-sm text-secondary-text no-underline hover:underline khmer-safe"
            href={`/${locale}/contracts`}
          >
            <ArrowLeftIcon {...icon} />
            {t("conBack")}
          </Link>
          <h1 className="break-words text-2xl font-semibold khmer-safe">
            {t("conTitle", { reference: contract.reference })}
          </h1>
          <p className="mt-1 text-sm text-secondary-text khmer-safe">
            {contract.tenant} · {contract.property} — {contract.room}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden flex-wrap gap-2 md:flex">
            {quiet("btn border-base-300 bg-base-100")}
          </div>
          {can.renew && (
            <Button className="btn-primary" onClick={() => open("renew")}>
              <ArrowPathIcon {...icon} />
              {t("conRenew")}
            </Button>
          )}
          {can.checkout && (
            <Link className="btn btn-warning" href={`${base}/checkout`}>
              <ArrowRightStartOnRectangleIcon {...icon} />
              {t("conCheckout")}
            </Link>
          )}
          <div className="md:hidden">
            <Dropdown
              label={t("conMore")}
              trigger={<EllipsisVerticalIcon {...icon} />}
              triggerClassName="btn border-base-300 bg-base-100"
              strategy="fixed"
            >
              {(done) =>
                quiet(`${dropdownItem} min-h-11 disabled:opacity-50`, done)
              }
            </Dropdown>
          </div>
        </div>
      </div>
      {can.manage && emailBlock && (
        <p id="email-block" className="text-sm text-secondary-text khmer-safe">
          {t("conEmailBlock_" + emailBlock)}
        </p>
      )}
      {contract.sample && <Alert tone="info">{t("conSample")}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 gap-5">
          <DetailsCard contract={contract} onEdit={() => open("edit")} />
          <OccupantsCard contract={contract} onSaved={saved} />
        </div>
        <div className="grid min-w-0 gap-5">
          <AgreementCard contract={contract} onSaved={saved} />
          <DepositCard contract={contract} onSaved={saved} />
        </div>
      </div>
      {(dialog === "edit" || dialog === "renew") && (
        <ContractTermsModal
          contract={contract}
          renew={dialog === "renew"}
          onClose={close}
          onSaved={saved}
        />
      )}
      {dialog === "invoice" && (
        <NewInvoiceModal contract={contract} onClose={close} onSaved={saved} />
      )}
      {dialog === "email" && tenantEmail && (
        <EmailAgreementModal
          contract={contract}
          recipient={tenantEmail}
          onClose={close}
          onSent={(result) => finish(result.sample, "conEmailSent")}
        />
      )}
    </div>
  );
}
