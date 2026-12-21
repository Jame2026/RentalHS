import { getTranslations } from "next-intl/server";
import { AppError } from "@/backend/errors/app-error";
import { getInventory } from "@/backend/modules/inventory";
import {
  inventoryQuerySchema,
  type InventoryQuery,
} from "@/shared/schemas/inventory.schema";
import { Alert } from "@/frontend/components/ui/Alert";
import { InventoryPage } from "@/frontend/features/inventory/InventoryPage";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const pick = (key: string) =>
    typeof raw[key] === "string" && raw[key] ? raw[key] : undefined;
  const parsed = inventoryQuerySchema.safeParse({
    q: pick("q")?.slice(0, 80),
    category: pick("category"),
    property: pick("property"),
    low: pick("low"),
    archived: pick("archived"),
    page: pick("page"),
  });
  const query = parsed.success ? parsed.data : inventoryQuerySchema.parse({});
  const list = await load(query);
  if (!list) {
    const t = await getTranslations();
    return <Alert>{t("invDenied")}</Alert>;
  }
  return (
    <InventoryPage
      list={list}
      filters={{
        q: query.q,
        category: query.category ?? "",
        property: query.property ?? "",
        low: query.low === "1",
        archived: query.archived === "1",
      }}
    />
  );
}

async function load(query: InventoryQuery) {
  try {
    return await getInventory(query);
  } catch (error) {
    if (error instanceof AppError && error.code === "FORBIDDEN") return null;
    throw error;
  }
}
