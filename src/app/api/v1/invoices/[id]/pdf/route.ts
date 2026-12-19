import { getInvoicePdf } from "@/backend/modules/invoices/invoice.pdf";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  return getInvoicePdf(id.slice(0, 64));
}
