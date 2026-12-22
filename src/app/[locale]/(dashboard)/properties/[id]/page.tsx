import { readApi, ApiReadError } from "@/frontend/lib/server-api";
import type {
  PropertyDetail,
  RoomFormOptions,
} from "@/shared/types/property.types";
import { PropertyPage } from "@/frontend/features/properties/PropertyPage";
import { propertyRoomsSchema } from "@/shared/schemas/property.schema";
import NotFound from "./not-found";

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
  const parsed = propertyRoomsSchema.safeParse({
    q: pick("q")?.slice(0, 80),
    status: pick("status"),
    page: pick("page"),
  });
  // An invalid link falls back to all rooms.
  const query = parsed.success ? parsed.data : propertyRoomsSchema.parse({});
  const [property, options] = await Promise.all([
    readApi<PropertyDetail>(
      `properties/${encodeURIComponent(id)}`,
      query,
    ).catch((error: unknown) => {
      if (error instanceof ApiReadError && error.code === "NOT_FOUND")
        return null;
      throw error;
    }),
    readApi<RoomFormOptions>("room-options", { propertyId: id }),
  ]);
  // Rendered here because notFound() can leave a page that is already
  // streaming unfinished. The status is 200 either way.
  if (!property) return <NotFound />;
  const settings = pick("settings") === "1";
  return (
    <PropertyPage
      key={id}
      settings={settings}
      property={property}
      options={options}
      q={query.q}
      status={query.status ?? ""}
    />
  );
}
