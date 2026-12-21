import {
  expenseQuerySchema,
  inventoryPageSize,
} from "@/shared/schemas/inventory.schema";
import type { ExpenseList } from "@/shared/types/inventory.types";
import { permittedProperties } from "../../auth/authorize";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readStoredFile } from "../../integrations/storage/private-files";
import { findReceipt, listExpenses } from "./expense.queries";

// A user without the permission in any property gets a refusal.
async function readable() {
  const ids = permittedProperties(await requireAuth(), "expenses:read");
  if (!ids.length) throw new AppError("FORBIDDEN");
  return ids;
}

export async function getExpenses(page: number): Promise<ExpenseList> {
  if (application.demo)
    return {
      rows: [],
      page: 1,
      limit: inventoryPageSize,
      total: 0,
      demo: true,
    };
  return {
    ...(await listExpenses(prisma, await readable(), page)),
    demo: false,
  };
}

export const getExpenseList = (request: Request) =>
  handleRequest(async () => {
    const input = expenseQuerySchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!input.success) throw new AppError("INVALID_INPUT");
    return Response.json(await getExpenses(input.data.page), {
      headers: { "Cache-Control": "private, no-store" },
    });
  });

export const getReceipt = (
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) =>
  handleRequest(async () => {
    if (application.demo) throw new AppError("NOT_FOUND");
    const found = await findReceipt(
      prisma,
      await readable(),
      (await params).id,
    );
    if (!found?.receiptKey) throw new AppError("NOT_FOUND");
    const name = encodeURIComponent(found.receiptName ?? "receipt").replace(
      /['()*]/g,
      (char) => "%" + char.charCodeAt(0).toString(16).toUpperCase(),
    );
    const bytes = await readStoredFile(found.receiptKey);
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": found.receiptType ?? "application/octet-stream",
        "Content-Disposition": `inline; filename*=UTF-8''${name}`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
