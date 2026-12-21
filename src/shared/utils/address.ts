// The parts of an address that are filled in, on one line.
export const fullAddress = (place: {
  address?: string | null;
  commune?: string | null;
  district?: string | null;
  province?: string | null;
  postalCode?: string | null;
  country?: string | null;
}) =>
  [
    place.address,
    place.commune,
    place.district,
    [place.province, place.postalCode].filter(Boolean).join(" "),
    place.country,
  ]
    .filter(Boolean)
    .join(", ");
