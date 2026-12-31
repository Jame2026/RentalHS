import { cambodiaProvinces } from "../../../../shared/constants/cambodia-address";

export type GeocodeResult = {
  address_components: { long_name: string; types: string[] }[];
};

export type GeocodedAddress = {
  street: string;
  // The same street split, for forms with a separate home number box.
  houseNo: string;
  road: string;
  province: string;
  district: string;
  commune: string;
};

// Google writes "Khan Sen Sok" where the lists say "Sen Sok".
const normalize = (name: string) =>
  name
    .toLowerCase()
    .replace(/[\s\u200b.'’-]/g, "")
    .replace(/^(khan|sangkat|khum|srok|krong)/, "")
    .replace(/(province|district|municipality|city|commune)$/, "")
    .replace(/^(រាជធានី|ខេត្ត|ខណ្ឌ|ស្រុក|ក្រុង|សង្កាត់|ឃុំ|ភូមិ)/, "");

// Results in either language may be mixed. Known places are named in `language`.
// A place missing from the lists keeps Google's own name.
export function geocodedAddress(
  results: readonly GeocodeResult[],
  language: "km" | "en",
): GeocodedAddress {
  const components = results.flatMap((result) => result.address_components);
  const names = new Set(components.map((c) => normalize(c.long_name)));
  const known = <T extends { en: string; km: string }>(places: readonly T[]) =>
    places.find((p) => names.has(normalize(p.en)) || names.has(normalize(p.km)));
  // Prefer a name written in the form's language.
  const named = (...types: string[]) => {
    const found = components.filter((c) =>
      types.some((type) => c.types.includes(type)),
    );
    const khmer = language === "km";
    const best =
      found.find((c) => /[\u1780-\u17FF]/.test(c.long_name) === khmer) ??
      found[0];
    return best?.long_name ?? "";
  };

  const province = known(cambodiaProvinces);
  const district = known(province?.districts ?? []);
  const commune = known(district?.villages ?? []);
  const number = named("street_number");
  const route = named("route");
  return {
    street: route ? [number, route].filter(Boolean).join(" ") : "",
    houseNo: number,
    road: route,
    province: province?.[language] ?? "",
    district: district?.[language] ?? named("administrative_area_level_2"),
    commune:
      commune?.[language] ??
      named("administrative_area_level_3", "sublocality_level_1"),
  };
}
