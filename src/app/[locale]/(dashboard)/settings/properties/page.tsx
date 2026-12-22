import { readApi } from "@/frontend/lib/server-api";
import { PropertiesPage } from "@/frontend/features/properties/PropertiesPage";
import type {
  PropertyList,
  PropertyDetail,
} from "@/shared/types/property.types";
import { PropertySettingsEditor } from "@/frontend/features/properties/components/PropertySettingsEditor";

export default async function PropertySettings({
  searchParams,
}: {
  searchParams: Promise<{
    archived?: string;
    records?: string;
    id?: string;
    new?: string;
    form?: string;
  }>;
}) {
  const params = await searchParams;
  const archived = params.archived === "1";
  const list = await readApi<PropertyList>("properties", {
    archived: archived ? "1" : undefined,
  });
  if (!archived && params.records !== "1" && list.canCreate) {
    const options = list.rows
      .filter((row) => row.canEdit && row.canArchive)
      .map(({ id, name, code }) => ({ id, name, code }));
    if (!params.id && !params.form && params.new !== "1")
      return <PropertySettingsEditor manage options={options} />;
    const selected = params.id
      ? options.find((row) => row.id === params.id)
      : options[0];
    if (params.new === "1" || (!options.length && !params.id))
      return <PropertySettingsEditor formId={params.form} options={options} />;
    if (selected) {
      const property = await readApi<PropertyDetail>(
        "properties/" + encodeURIComponent(selected.id),
      );
      if (property.can.edit && property.can.billing && property.profile.billing)
        return (
          <PropertySettingsEditor
            formId={params.form}
            property={property}
            options={options}
          />
        );
    }
  }
  return <PropertiesPage key={String(archived)} settings list={list} />;
}
