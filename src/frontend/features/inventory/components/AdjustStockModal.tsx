"use client";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { adjustmentReasons } from "@/shared/schemas/inventory.schema";
import type {
  InventoryActionResult,
  InventoryRow,
} from "@/shared/types/inventory.types";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";
import { formatStock, subtractQuantity } from "@/shared/utils/stock";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { adjustInventoryStock, errorMessageKey } from "../api/inventory.api";

export function AdjustStockModal({
  item,
  onClose,
  onSaved,
}: {
  item: InventoryRow;
  onClose: () => void;
  onSaved: (result: InventoryActionResult, noticeKey: string) => void;
}) {
  const t = useTranslations();
  const [requestKey] = useState(() => crypto.randomUUID());
  const [counted, setCounted] = useState(item.quantity);
  const [reason, setReason] =
    useState<(typeof adjustmentReasons)[number]>("count_correction");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const clean = fromKhmerNumber(counted.trim());
  const validCount = /^\d{1,9}(\.\d{1,3})?$/.test(clean);
  const diff = validCount ? subtractQuantity(clean, item.quantity) : null;
  const noChange = diff === "0";

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !validCount || noChange) return;
    setError("");
    setBusy(true);
    try {
      const result = await adjustInventoryStock(item.id, {
        requestKey,
        counted: counted.trim(),
        expected: item.quantity,
        reason,
        notes: notes.trim(),
      });
      onSaved(result, "invAdjustmentSaved");
    } catch (err) {
      setError(t(errorMessageKey(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`${t("invAdjustStock")} · ${item.name}`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        {error && <Alert>{error}</Alert>}

        <div className="grid gap-2 rounded-lg bg-base-200 px-3 py-2 text-sm sm:grid-cols-2">
          <div>
            <span className="text-secondary-text">{t("invCurrentStock")}: </span>
            <strong className="tabular-nums">
              {formatStock(item.quantity)} {item.unit}
            </strong>
          </div>
          <div>
            <span className="text-secondary-text">{t("invDifference")}: </span>
            <strong className="tabular-nums">
              {diff === null
                ? "—"
                : `${diff.startsWith("-") || diff === "0" ? "" : "+"}${formatStock(diff)} ${item.unit}`}
            </strong>
          </div>
        </div>

        <FormField label={`${t("invFieldCounted")} (${item.unit})`}>
          {(props) => (
            <Input
              {...props}
              inputMode="decimal"
              required
              value={counted}
              onChange={(e) => setCounted(e.target.value)}
            />
          )}
        </FormField>

        <FormField label={t("invFieldReason")}>
          {(props) => (
            <Select
              {...props}
              value={reason}
              onChange={(e) =>
                setReason(e.target.value as (typeof adjustmentReasons)[number])
              }
            >
              {adjustmentReasons.map((code) => (
                <option key={code} value={code}>
                  {t("invReason_" + code)}
                </option>
              ))}
            </Select>
          )}
        </FormField>

        <FormField label={t("invFieldNotes")}>
          {(props) => (
            <textarea
              {...props}
              className="textarea textarea-bordered w-full"
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          )}
        </FormField>

        <div className="flex justify-end gap-2 pt-2">
          <Button className="btn-ghost" onClick={onClose} disabled={busy}>
            {t("invCancel")}
          </Button>
          <Button
            type="submit"
            className="btn-primary"
            disabled={busy || !validCount || noChange}
          >
            {t(busy ? "invSaving" : "invSave")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
