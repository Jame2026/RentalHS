import { notFound } from "next/navigation";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { InvoicePage } from "@/frontend/features/invoices/InvoicePage";
import type { InvoiceDetail } from "@/shared/types/invoice.types";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const invoice = await readApi<InvoiceDetail>(
    "invoices/" + encodeURIComponent(decodeURIComponent(id)),
  ).catch((error: unknown) => {
    if (error instanceof ApiReadError) notFound();
    throw error;
  });
  return <InvoicePage invoice={invoice} />;
}
