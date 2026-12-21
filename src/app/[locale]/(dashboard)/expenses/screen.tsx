import { readApi, ApiReadError } from "@/frontend/lib/server-api";
import type { ExpenseList } from "@/shared/types/inventory.types";
import { getTranslations } from "next-intl/server";
import { expenseQuerySchema } from "@/shared/schemas/inventory.schema";
import { Alert } from "@/frontend/components/ui/Alert";
import { ExpensesPage } from "@/frontend/features/expenses/ExpensesPage";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const parsed = expenseQuerySchema.safeParse({
    page: typeof raw.page === "string" && raw.page ? raw.page : undefined,
  });
  const page = parsed.success ? parsed.data.page : 1;
  let list: ExpenseList;
  try {
    list = await readApi<ExpenseList>("expenses", { page });
  } catch (error) {
    if (error instanceof ApiReadError && error.code === "FORBIDDEN") {
      const t = await getTranslations();
      return <Alert>{t("expDenied")}</Alert>;
    }
    throw error;
  }
  return <ExpensesPage list={list} />;
}
