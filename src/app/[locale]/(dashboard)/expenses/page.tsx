import { getTranslations } from "next-intl/server";
import { AppError } from "@/backend/errors/app-error";
import { getExpenses } from "@/backend/modules/expenses";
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
  try {
    const list = await getExpenses(page);
    return <ExpensesPage list={list} />;
  } catch (error) {
    if (error instanceof AppError && error.code === "FORBIDDEN") {
      const t = await getTranslations();
      return <Alert>{t("expDenied")}</Alert>;
    }
    throw error;
  }
}
