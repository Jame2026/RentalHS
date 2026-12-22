import { readApi } from "@/frontend/lib/server-api";
import { PropertiesPage } from "@/frontend/features/properties/PropertiesPage";
import type { PropertyList } from "@/shared/types/property.types";

export default async function PropertySettings({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string }>;
}) {
  const archived = (await searchParams).archived === "1";
  const list = await readApi<PropertyList>("properties", {
    archived: archived ? "1" : undefined,
  });
  return <PropertiesPage key={String(archived)} settings list={list} />;
}
