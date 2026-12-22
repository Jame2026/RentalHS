import { readApi, ApiReadError } from "@/frontend/lib/server-api";
import type { InventoryList } from "@/shared/types/inventory.types";
import type { AssetRow } from "@/shared/types/asset.types";
import type { AssetRoomOption } from "@/frontend/features/inventory/components/AssetFormModal";
import { getTranslations } from "next-intl/server";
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
  const data = await load(query);
  if (!data) {
    const t = await getTranslations();
    return <Alert>{t("invDenied")}</Alert>;
  }
  const { list, assetRooms, assets } = data;
  return (
    <InventoryPage
      list={list}
      assetRooms={assetRooms}
      assets={assets}
      tab={pick("tab") === "assets" ? "assets" : "stock"}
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
    return await readApi<{
      list: InventoryList;
      assetRooms: AssetRoomOption[];
      assets: AssetRow[];
    }>("inventory-view", query);
  } catch (error) {
    if (error instanceof ApiReadError && error.code === "FORBIDDEN")
      return null;
    throw error;
  }
}
