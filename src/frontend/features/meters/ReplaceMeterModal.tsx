"use client";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import {
  utilities,
  type UtilityKind,
} from "@/shared/schemas/meter-reading.schema";
import type { MeterReadingRow } from "@/shared/types/meter-reading.types";
import { localDate } from "@/shared/utils/date";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";

const labels = { electricity: "mtrElectricity", water: "mtrWater" } as const;

export function ReplaceMeterModal({
  row,
  period,
  onClose,
  onSaved,
}: {
  row: MeterReadingRow;
  period: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations();
  const choices = utilities.filter((utility) => row[utility].meterId);
  const [utility, setUtility] = useState<UtilityKind>(choices[0]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const today = localDate();
  const { meterId, previous } = row[utility];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setFailed(false);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const response = await fetch(
      `/api/v1/meters/${encodeURIComponent(meterId!)}/replacement`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: text("date"),
          finalValue: text("finalValue"),
          startValue: text("startValue"),
          serial: text("serial"),
        }),
      },
    ).catch(() => null);
    setBusy(false);
    if (response?.ok) onSaved();
    else setFailed(true);
  }

  return (
    <Modal
      title={t("mtrReplaceTitle", {
        utility: t(labels[utility]),
        room: row.room,
      })}
      onClose={onClose}
    >
      <form className="grid gap-4" onSubmit={submit}>
        <p className="text-sm text-secondary-text khmer-safe">
          {t("mtrReplaceHint")}
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("mtrWhich")}>
            {(control) => (
              <Select
                {...control}
                className="w-full"
                value={utility}
                onChange={(event) =>
                  setUtility(event.target.value as UtilityKind)
                }
              >
                {choices.map((value) => (
                  <option key={value} value={value}>
                    {t(labels[value])}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
          <FormField label={t("mtrDate")}>
            {(control) => (
              <DateSelect
                id={control.id}
                name="date"
                defaultValue={today.startsWith(period) ? today : ""}
                minYear={Math.max(1990, Number(period.slice(0, 4)) - 1)}
                maxYear={Number(today.slice(0, 4))}
              />
            )}
          </FormField>
          <FormField
            label={t("mtrFinal")}
            hint={`${t("mtrPrevious")}: ${previous ?? "—"}`}
          >
            {(control) => (
              <Input
                {...control}
                name="finalValue"
                inputMode="decimal"
                autoComplete="off"
                required
              />
            )}
          </FormField>
          <FormField label={t("mtrStart")}>
            {(control) => (
              <Input
                {...control}
                name="startValue"
                inputMode="decimal"
                autoComplete="off"
                required
                defaultValue="0"
              />
            )}
          </FormField>
          <FormField label={t("mtrSerial")} className="sm:col-span-2">
            {(control) => (
              <Input
                {...control}
                name="serial"
                maxLength={64}
                autoComplete="off"
              />
            )}
          </FormField>
        </div>
        {failed && <Alert>{t("mtrReplaceFailed")}</Alert>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t("mtrCancel")}</Button>
          <Button type="submit" className="btn-primary" disabled={busy}>
            {t("mtrReplace")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
