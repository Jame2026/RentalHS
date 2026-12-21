import { getProperties } from "@/backend/modules/properties";
import { PropertiesPage } from "@/frontend/features/properties/PropertiesPage";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ archived?: string }>;
}) {
  const archived = (await searchParams).archived === "1";
  return <PropertiesPage list={await getProperties(archived)} />;
}
