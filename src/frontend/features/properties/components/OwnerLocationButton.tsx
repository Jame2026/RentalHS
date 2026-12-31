"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  cambodiaProvinces,
  formatCambodiaAddress,
  parseCambodiaAddress,
} from "@/shared/constants/cambodia-address";
import { geocodedAddress } from "./geocodedAddress";
import { reverseGeocode } from "./MapPicker";

type Status =
  | "idle"
  | "locating"
  | "propAddressFilled"
  | "propAddressNotFound"
  | "propLocationDenied"
  | "propLocationFailed";

// Fills the owner's home address from where the device is now. It leaves the
// property's own coordinates and map link alone.
export function OwnerLocationButton({
  apiKey,
  language,
  address,
  onFill,
}: {
  apiKey: string;
  language: "km" | "en";
  address: string;
  onFill: (address: string) => void;
}) {
  const t = useTranslations();
  const [status, setStatus] = useState<Status>("idle");

  async function fill(lat: number, lng: number) {
    try {
      const found = geocodedAddress(
        await reverseGeocode(apiKey, language, { lat, lng }),
        language,
      );
      const province = cambodiaProvinces.find(
        (p) => p[language] === found.province,
      );
      if (!province) return setStatus("propAddressNotFound");
      // A name missing from the dropdowns would be saved but not shown.
      const district = province.districts.find(
        (d) => d[language] === found.district,
      );
      const listed = district?.villages ?? [];
      const village =
        district &&
        (!listed.length || listed.some((v) => v[language] === found.commune))
          ? found.commune
          : "";
      const current = parseCambodiaAddress(address, language);
      onFill(
        formatCambodiaAddress(
          {
            houseNo: found.houseNo || current.houseNo,
            street: found.road || current.street,
            village,
            district: district?.[language] ?? "",
            province: province[language],
          },
          language,
        ),
      );
      setStatus("propAddressFilled");
    } catch {
      setStatus("propAddressNotFound");
    }
  }

  function locate() {
    if (!navigator.geolocation) return setStatus("propLocationFailed");
    setStatus("locating");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => fill(coords.latitude, coords.longitude),
      (error) =>
        setStatus(
          error.code === error.PERMISSION_DENIED
            ? "propLocationDenied"
            : "propLocationFailed",
        ),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  return (
    <div className="mb-2 flex flex-wrap items-center gap-3">
      <button
        type="button"
        className="btn btn-sm btn-outline"
        disabled={status === "locating"}
        onClick={locate}
      >
        {t("propUseLocation")}
      </button>
      <p aria-live="polite" className="text-sm text-secondary-text khmer-safe">
        {status === "idle"
          ? t("propOwnerLocationHint")
          : t(status === "locating" ? "propLocating" : status)}
      </p>
    </div>
  );
}
