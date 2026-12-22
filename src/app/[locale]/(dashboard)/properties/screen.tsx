import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { readApi } from "@/frontend/lib/server-api";
import type {
  PropertyList,
  PropertyExportRecord,
} from "@/shared/types/property.types";
import { PropertiesPage } from "@/frontend/features/properties/PropertiesPage";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string; settings?: string }>;
}) {
  const params = await searchParams;
  const archived = params.archived === "1";
  if (params.settings === "1")
    redirect(
      `/${await getLocale()}/settings/properties${archived ? "?archived=1" : ""}`,
    );
  const { list, exportRecords } = await readApi<{
    list: PropertyList;
    exportRecords: PropertyExportRecord[];
  }>("property-list", { archived: archived ? "1" : undefined });
  return (
    <PropertiesPage
      key={String(archived)}
      settings={false}
      list={list}
      exportRecords={exportRecords}
    />
  );
}
