import { readApi, ApiReadError } from "@/frontend/lib/server-api";
import type { InventoryDetail } from "@/shared/types/inventory.types";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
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
  let item: InventoryDetail;
  try {
    item = await readApi<InventoryDetail>(
      `inventory/${encodeURIComponent(id)}`,
      query,
    );
  } catch (error) {
    if (error instanceof ApiReadError && error.code === "NOT_FOUND") notFound();
    if (error instanceof ApiReadError && error.code === "FORBIDDEN") {
      const t = await getTranslations();
      return <Alert>{t("invDenied")}</Alert>;
    }
    throw error;
  }
  return <InventoryDetailPage item={item} />;
}
