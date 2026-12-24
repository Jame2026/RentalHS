import { getTranslations } from "next-intl/server";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { Alert } from "@/frontend/components/ui/Alert";
import { InvoicesPage } from "@/frontend/features/invoices/InvoicesPage";
import { invoiceQuerySchema } from "@/shared/schemas/invoice-payment.schema";
import type { InvoiceList } from "@/shared/types/invoice.types";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  // A filter that makes no sense is left out rather than failing the page.
  const query = Object.fromEntries(
    Object.entries(invoiceQuerySchema.shape).flatMap(([key, schema]) => {
      const value = schema.safeParse(params[key]);
      return params[key] && value.success ? [[key, value.data as string]] : [];
    }),
  );
  const list = await readApi<InvoiceList>("invoices", query).catch(
    (error: unknown) => {
      if (error instanceof ApiReadError) return error;
      throw error;
    },
  );
  if (list instanceof ApiReadError) {
    const t = await getTranslations();
    return <Alert>{t("invcDenied")}</Alert>;
  }
  return <InvoicesPage list={list} query={query} />;
}
