import { useTranslations } from "next-intl";
import { ArrowDownTrayIcon, EyeIcon } from "@/frontend/lib/icons";

type Document =
  | { id: string; number: string }
  | { id: string; reference: string; period: string; totalMinor: string };

export function InvoicePdfActions({
  document,
  compact = false,
}: {
  document: Document;
  compact?: boolean;
}) {
  const t = useTranslations();
  const stored = "number" in document;
  const id = encodeURIComponent(document.id);
  const path = stored
    ? `/api/v1/invoices/${id}/pdf`
    : `/api/v1/billing/contracts/${id}/pdf`;
  const query = new URLSearchParams();
  if (!stored) {
    query.set("period", document.period);
    query.set("expectedTotalMinor", document.totalMinor);
  }
  const download = stored ? path : `${path}?${query}`;
  query.set("disposition", "inline");
  const reference = stored ? document.number : document.reference;
  const button = `btn btn-sm border-base-300 bg-base-100 ${compact ? "btn-square" : ""}`;
  return (
    <span className="inline-flex flex-wrap gap-2">
      <a
        className={button}
        href={`${path}?${query}`}
        target="_blank"
        rel="noopener noreferrer"
        title={t("invcPreviewPdf")}
      >
        <EyeIcon aria-hidden="true" className="size-4" />
        <span className={compact ? "sr-only" : undefined}>
          {t("invcPreviewPdf")}
        </span>
        <span className="sr-only"> {reference}</span>
      </a>
      <a className={button} href={download} download title={t("invcPdf")}>
        <ArrowDownTrayIcon aria-hidden="true" className="size-4" />
        <span className={compact ? "sr-only" : undefined}>{t("invcPdf")}</span>
        <span className="sr-only"> {reference}</span>
      </a>
    </span>
  );
}
