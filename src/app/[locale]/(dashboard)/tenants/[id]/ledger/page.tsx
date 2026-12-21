import { readApi, ApiReadError } from "@/frontend/lib/server-api";
import type {
  LedgerPage,
  LedgerSummary,
} from "@/shared/types/tenant-ledger.types";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import {
  ledgerQuerySchema,
  type LedgerQuery,
} from "@/shared/schemas/tenant-ledger.schema";
import { Alert } from "@/frontend/components/ui/Alert";
import {
  TenantLedgerPage,
  type LedgerFilters,
} from "@/frontend/features/tenant-ledger";

type Search = Record<string, string | string[] | undefined>;

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Search>;
}) {
  const { id } = await params;
  const raw = await searchParams;
  const pick = (key: string) =>
    typeof raw[key] === "string" ? raw[key] : undefined;
  const parsed = ledgerQuerySchema.safeParse({
    from: pick("from") || undefined,
    to: pick("to") || undefined,
    currency: pick("currency") || undefined,
    page: pick("page") || undefined,
    limit: pick("limit") || undefined,
  });
  const t = await getTranslations();
  // An invalid link falls back to the full ledger and says why.
  const query = parsed.success ? parsed.data : ledgerQuerySchema.parse({});
  const { page, limit, ...filter } = query;
  const data = await load(id, query);
  if (data === "notFound") notFound();
  if (data === "denied") return <Alert>{t("ledgerDenied")}</Alert>;
  const filters: LedgerFilters = {
    from: filter.from ?? "",
    to: filter.to ?? "",
    currency: filter.currency ?? "",
    page,
    limit,
  };
  return (
    <>
      {!parsed.success && (
        <Alert className="mb-4">{t("ledgerInvalidRange")}</Alert>
      )}
      <TenantLedgerPage
        tenantId={id}
        initialFilters={filters}
        summary={data.summary}
        page={data.page}
      />
    </>
  );
}

async function load(id: string, query: LedgerQuery) {
  const { page, limit, ...filter } = query;
  try {
    const [summary, firstPage] = await Promise.all([
      readApi<LedgerSummary>(
        `tenants/${encodeURIComponent(id)}/ledger/summary`,
        filter,
      ),
      readApi<LedgerPage>(`tenants/${encodeURIComponent(id)}/ledger`, {
        ...filter,
        page,
        limit,
      }),
    ]);
    return { summary, page: firstPage };
  } catch (error) {
    if (error instanceof ApiReadError && error.code === "NOT_FOUND")
      return "notFound" as const;
    if (error instanceof ApiReadError && error.code === "FORBIDDEN")
      return "denied" as const;
    throw error;
  }
}
