"use client";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  cambodiaProvinces,
  formatCambodiaAddress,
  type StructuredCambodiaAddress,
} from "@/shared/constants/cambodia-address";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";

export function CambodiaAddressInput({
  value,
  onChange,
  disabled = false,
  highlightEmpty = false,
  emptyClassName = "",
}: {
  value: string;
  onChange: (formatted: string) => void;
  disabled?: boolean;
  highlightEmpty?: boolean;
  emptyClassName?: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const lang = locale === "km" ? "km" : "en";
  const [parts, setParts] = useState<StructuredCambodiaAddress>({
    houseNo: "",
    street: "",
    village: "",
    district: "",
    province: "",
  });

  const selectedProvince = cambodiaProvinces.find(
    (p) => p.km === parts.province || p.en === parts.province,
  );
  const districts = selectedProvince?.districts ?? [];
  const selectedDistrict = districts.find(
    (d) => d.km === parts.district || d.en === parts.district,
  );
  const villages = selectedDistrict?.villages ?? [];

  function update(patch: Partial<StructuredCambodiaAddress>) {
    const next = { ...parts, ...patch };
    setParts(next);
    onChange(formatCambodiaAddress(next, lang));
  }

  const cls = (filled: boolean) =>
    highlightEmpty && !filled && !disabled ? emptyClassName : "";

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
      <label className="grid gap-1 text-xs">
        <span className="text-secondary-text">{t("addrHouseNo")}</span>
        <Input
          value={parts.houseNo}
          disabled={disabled}
          className={cls(!!parts.houseNo.trim())}
          onChange={(e) => update({ houseNo: e.target.value })}
        />
      </label>
      <label className="grid gap-1 text-xs">
        <span className="text-secondary-text">{t("addrStreet")}</span>
        <Input
          value={parts.street}
          disabled={disabled}
          className={cls(!!parts.street.trim())}
          onChange={(e) => update({ street: e.target.value })}
        />
      </label>
      <label className="grid gap-1 text-xs">
        <span className="text-secondary-text">{t("addrProvince")}</span>
        <Select
          value={parts.province}
          disabled={disabled}
          className={cls(!!parts.province)}
          onChange={(e) =>
            update({
              province: e.target.value,
              district: "",
              village: "",
            })
          }
        >
          <option value="">{t("addrSelectProvince")}</option>
          {cambodiaProvinces.map((province) => {
            const label = lang === "km" ? province.km : province.en;
            return (
              <option key={province.en} value={label}>
                {label}
              </option>
            );
          })}
        </Select>
      </label>
      <label className="grid gap-1 text-xs">
        <span className="text-secondary-text">{t("addrDistrict")}</span>
        <Select
          value={parts.district}
          disabled={disabled || !selectedProvince}
          className={cls(!!parts.district.trim())}
          onChange={(e) => update({ district: e.target.value, village: "" })}
        >
          <option value="">{t("addrSelectDistrict")}</option>
          {districts.map((district) => {
            const label = lang === "km" ? district.km : district.en;
            return (
              <option key={district.en} value={label}>
                {label}
              </option>
            );
          })}
        </Select>
      </label>
      <label className="grid gap-1 text-xs sm:col-span-2">
        <span className="text-secondary-text">{t("addrVillage")}</span>
        {selectedDistrict && villages.length === 0 ? (
          <Input
            value={parts.village}
            disabled={disabled}
            placeholder={t("addrSelectVillage")}
            className={cls(!!parts.village.trim())}
            onChange={(e) => update({ village: e.target.value })}
          />
        ) : (
          <Select
            value={parts.village}
            disabled={disabled || !selectedDistrict}
            className={cls(!!parts.village.trim())}
            onChange={(e) => update({ village: e.target.value })}
          >
            <option value="">{t("addrSelectVillage")}</option>
            {villages.map((village) => {
              const label = lang === "km" ? village.km : village.en;
              return (
                <option key={village.en} value={label}>
                  {label}
                </option>
              );
            })}
          </Select>
        )}
      </label>
      {value && (
        <p className="text-[11px] text-secondary-text sm:col-span-2 khmer-safe">
          {value}
        </p>
      )}
    </div>
  );
}
