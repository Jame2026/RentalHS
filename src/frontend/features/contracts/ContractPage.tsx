"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import type {
  ContractActionResult,
  ContractDetail,
} from "@/shared/types/contract.types";
import type { ContractAgreementView } from "@/shared/types/agreement.types";
import type { AgreementLanguage } from "@/shared/utils/agreement-template";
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
import { agreementsApi } from "./api/agreements.api";
import { AgreementCard } from "./components/AgreementCard";
import { AgreementTab } from "./components/AgreementTab";
import { ContractTermsModal } from "./components/ContractTermsModal";
import { DepositCard } from "./components/DepositCard";
import { DetailsCard } from "./components/DetailsCard";
import { EmailAgreementModal } from "./components/EmailAgreementModal";
import { NewInvoiceModal } from "./components/NewInvoiceModal";
import { OccupantsCard } from "./components/OccupantsCard";

type Dialog = "edit" | "email" | "invoice" | "renew";
type Tab = "overview" | "agreement";

export function ContractPage({
  contract,
  initialTab = "overview",
}: {
  contract: ContractDetail;
  initialTab?: Tab;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [agreementLanguage, setAgreementLanguage] =
    useState<AgreementLanguage>(locale === "en" ? "en" : "km");
  const [agreementRecord, setAgreementRecord] =
    useState<ContractAgreementView | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState("");
  const { can, emailBlock, tenantEmail } = contract;
  const base = `/${locale}/contracts/${encodeURIComponent(contract.id)}`;

  function switchTab(next: Tab) {
    setTab(next);
    const target = next === "agreement" ? `${base}?tab=agreement` : base;
    router.replace(target, { scroll: false });
  }

  async function handlePrintAgreement() {
    // Open the clean server-generated A4 PDF directly so browser print
    // headers/footers (date, title, URL) never appear on the printed document.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    try {
      const response = await fetch(
        agreementsApi.pdfUrl(contract.id, agreementLanguage),
      );
      if (!response.ok) throw new Error("HTTP " + response.status);
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      if (tab) {
        tab.location.replace(url);
      } else {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    } catch {
      tab?.close();
      window.print();
    }
    if (
      can.manage &&
      agreementRecord &&
      !agreementRecord.printedAt &&
      !(agreementRecord.signedAt && agreementRecord.signedFilePaths.length > 0)
    ) {
      try {
        const updated = await agreementsApi.updateRecord(contract.id, {
          printedAt: new Date().toISOString(),
        });
        setAgreementRecord(updated);
        startTransition(() => router.refresh());
      } catch {
        // Print already opened; status can be retried on next action.
      }
    }
  }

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
      <div className="flex flex-wrap items-end justify-between gap-4 print:hidden">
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
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          {tab === "agreement" && agreementRecord ? (
            <>
              <a
                className="btn border-base-300 bg-base-100"
                href={agreementsApi.docUrl(contract.id, agreementLanguage)}
              >
                {t("cagDownloadDoc")}
              </a>
              <a
                className="btn border-base-300 bg-base-100"
                href={agreementsApi.pdfUrl(contract.id, agreementLanguage)}
              >
                {t("cagDownloadPdf")}
              </a>
              <Button className="btn-primary" onClick={handlePrintAgreement}>
                <PrinterIcon {...icon} />
                {agreementRecord.missingFields.length > 0
                  ? t("cagPrintWithBlanks")
                  : t("conPrint")}
              </Button>
            </>
          ) : (
            <>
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
            </>
          )}
        </div>
      </div>
      <div
        role="tablist"
        aria-label={t("contracts")}
        className="flex gap-6 border-b border-base-300 print:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "overview"}
          onClick={() => switchTab("overview")}
          className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition-colors khmer-safe ${
            tab === "overview"
              ? "border-primary text-primary-text"
              : "border-transparent text-secondary-text hover:text-base-content"
          }`}
        >
          {t("cagTabOverview")}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "agreement"}
          onClick={() => switchTab("agreement")}
          className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition-colors khmer-safe ${
            tab === "agreement"
              ? "border-primary text-primary-text"
              : "border-transparent text-secondary-text hover:text-base-content"
          }`}
        >
          {t("conColAgreement")}
        </button>
      </div>
      {tab === "overview" && can.manage && emailBlock && (
        <p id="email-block" className="text-sm text-secondary-text khmer-safe print:hidden">
          {t("conEmailBlock_" + emailBlock)}
        </p>
      )}
      {contract.sample && (
        <div className="print:hidden">
          <Alert tone="info">{t("conSample")}</Alert>
        </div>
      )}
      {notice && (
        <div className="print:hidden">
          <Alert tone="success">{notice}</Alert>
        </div>
      )}
      {tab === "agreement" ? (
        <AgreementTab
          contractId={contract.id}
          canManage={can.manage}
          language={agreementLanguage}
          onLanguageChange={setAgreementLanguage}
          onRecordLoaded={setAgreementRecord}
          onStatusChange={() => startTransition(() => router.refresh())}
        />
      ) : (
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
      )}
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
