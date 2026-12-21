import {
  getProperties,
  getPropertyExportRecords,
} from "@/backend/modules/properties";
import { PropertiesPage } from "@/frontend/features/properties/PropertiesPage";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string }>;
}) {
  const archived = (await searchParams).archived === "1";
  const [list, exportRecords] = await Promise.all([
    getProperties(archived),
    getPropertyExportRecords(archived),
  ]);
  return <PropertiesPage list={list} exportRecords={exportRecords} />;
}
