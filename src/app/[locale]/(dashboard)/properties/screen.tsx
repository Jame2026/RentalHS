import { readApi } from "@/frontend/lib/server-api";
import type {
  PropertyList,
  PropertyExportRecord,
} from "@/shared/types/property.types";
import { PropertiesPage } from "@/frontend/features/properties/PropertiesPage";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string }>;
}) {
  const archived = (await searchParams).archived === "1";
  const { list, exportRecords } = await readApi<{
    list: PropertyList;
    exportRecords: PropertyExportRecord[];
  }>("property-list", { archived: archived ? "1" : undefined });
  return <PropertiesPage list={list} exportRecords={exportRecords} />;
}
