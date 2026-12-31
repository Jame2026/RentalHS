"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";

type Size = { width: string; length: string };

// Width x length, in metres, as square metres. Empty until both are set.
export function roomArea({ width, length }: Size) {
  const w = Number(fromKhmerNumber(width));
  const l = Number(fromKhmerNumber(length));
  if (!(w > 0 && l > 0)) return null;
  return String(Number((w * l).toFixed(2)));
}

// Width and length only help fill in the area. The area is what is saved,
// and it can still be typed by hand.
export function RoomSizeFields({
  onArea,
}: {
  onArea: (area: string) => void;
}) {
  const t = useTranslations();
  const [size, setSize] = useState<Size>({ width: "", length: "" });
  function change(next: Size) {
    setSize(next);
    const area = roomArea(next);
    if (area) onArea(area);
  }
  return (
    <>
      <FormField label={t("roomWidth")}>
        {(field) => (
          <Input
            {...field}
            type="text"
            inputMode="decimal"
            maxLength={6}
            value={size.width}
            onChange={(e) => change({ ...size, width: e.target.value })}
          />
        )}
      </FormField>
      <FormField label={t("roomLength")}>
        {(field) => (
          <Input
            {...field}
            type="text"
            inputMode="decimal"
            maxLength={6}
            value={size.length}
            onChange={(e) => change({ ...size, length: e.target.value })}
          />
        )}
      </FormField>
    </>
  );
}
