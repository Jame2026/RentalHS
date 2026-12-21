import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { AppError } from "@/backend/errors/app-error";
import { getInventoryItem } from "@/backend/modules/inventory";
import { historyQuerySchema } from "@/shared/schemas/inventory.schema";
import { Alert } from "@/frontend/components/ui/Alert";
import { InventoryDetailPage } from "@/frontend/features/inventory/InventoryDetailPage";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const raw = await searchParams;
  const pick = (key: string) =>
    typeof raw[key] === "string" && raw[key] ? raw[key] : undefined;
  const parsed = historyQuerySchema.safeParse({
    page: pick("page"),
    movement: pick("movement"),
  });
  const query = parsed.success ? parsed.data : historyQuerySchema.parse({});
  try {
    const item = await getInventoryItem(id, query);
    return <InventoryDetailPage item={item} />;
  } catch (error) {
    if (error instanceof AppError && error.code === "NOT_FOUND") notFound();
    if (error instanceof AppError && error.code === "FORBIDDEN") {
      const t = await getTranslations();
      return <Alert>{t("invDenied")}</Alert>;
    }
    throw error;
  }
}
