"use client";
import { useChoices } from "./FieldOptions";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { ledgerPaymentMethods } from "@/shared/schemas/tenant-ledger.schema";
import type {
  InventoryActionResult,
  InventoryRow,
} from "@/shared/types/inventory.types";
import { localDate } from "@/shared/utils/date";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";
import { purchaseTotal, typedTotal, unitFromTotal } from "@/shared/utils/stock";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { formatMinor } from "@/frontend/features/billing/utils/billing-format";
import { buyInventoryStock, errorMessageKey } from "../api/inventory.api";

const qtyOk = (value: string) =>
  /^\d{1,9}(\.\d{1,3})?$/.test(value) && /[1-9]/.test(value);
const priceOk = (value: string) =>
  /^\d{1,9}(\.\d{1,4})?$/.test(value) && /[1-9]/.test(value);

export function BuyStockModal({
  item,
  onClose,
  onSaved,
}: {
  item: InventoryRow;
  onClose: () => void;
  onSaved: (result: InventoryActionResult, noticeKey: string) => void;
}) {
  const t = useTranslations();
  const { data: lists } = useChoices(item.propertyId);
  const [requestKey] = useState(() => crypto.randomUUID());
  const [quantity, setQuantity] = useState("");
  const [priceBy, setPriceBy] = useState<"unit" | "total">("unit");
  const [unitCost, setUnitCost] = useState("");
  const [totalCost, setTotalCost] = useState("");
  const [date, setDate] = useState(() => localDate());
  const [supplier, setSupplier] = useState(item.preferredSupplier);
  const [method, setMethod] =
    useState<(typeof ledgerPaymentMethods)[number]>("cash");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const cleanQty = fromKhmerNumber(quantity.trim());
  const cleanUnit = fromKhmerNumber(unitCost.trim());
  const cleanTotal = fromKhmerNumber(totalCost.trim());

  let preview = "";
  if (qtyOk(cleanQty)) {
    if (priceBy === "unit" && priceOk(cleanUnit)) {
      preview = formatMinor(
        purchaseTotal(cleanQty, cleanUnit, item.currency),
        item.currency,
      );
    } else if (priceBy === "total" && priceOk(cleanTotal)) {
      const minor = typedTotal(cleanTotal, item.currency);
      if (minor && minor > 0n) {
        preview = `${unitFromTotal(cleanQty, minor, item.currency)} ${item.currency}`;
      }
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      const result = await buyInventoryStock(
        item.id,
        {
          requestKey,
          quantity: quantity.trim(),
          priceBy,
          unitCost: priceBy === "unit" ? unitCost.trim() : "",
          totalCost: priceBy === "total" ? totalCost.trim() : "",
          date,
          supplier: supplier.trim(),
          method,
          reference: reference.trim(),
          notes: notes.trim(),
        },
        receipt,
      );
      onSaved(result, "invPurchaseSaved");
    } catch (err) {
      setError(t(errorMessageKey(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`${t("invBuyStock")} · ${item.name}`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        {error && <Alert>{error}</Alert>}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={`${t("invFieldQuantity")} (${item.unit})`}>
            {(props) => (
              <Input
                {...props}
                inputMode="decimal"
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
              />
            )}
          </FormField>

          <FormField label={t("invFieldPriceBy")}>
            {(props) => (
              <Select
                {...props}
                value={priceBy}
                onChange={(e) =>
                  setPriceBy(e.target.value === "total" ? "total" : "unit")
                }
              >
                <option value="unit">{t("invPriceByUnit")}</option>
                <option value="total">{t("invPriceByTotal")}</option>
              </Select>
            )}
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {priceBy === "unit" ? (
            <FormField label={`${t("invFieldUnitCost")} (${item.currency})`}>
              {(props) => (
                <Input
                  {...props}
                  inputMode="decimal"
                  required
                  value={unitCost}
                  onChange={(e) => setUnitCost(e.target.value)}
                />
              )}
            </FormField>
          ) : (
            <FormField label={`${t("invFieldTotalCost")} (${item.currency})`}>
              {(props) => (
                <Input
                  {...props}
                  inputMode="decimal"
                  required
                  value={totalCost}
                  onChange={(e) => setTotalCost(e.target.value)}
                />
              )}
            </FormField>
          )}

          <div className="grid content-end gap-1 rounded-lg bg-base-200 px-3 py-2">
            <span className="text-xs text-secondary-text">
              {t(
                priceBy === "unit" ? "invCalculatedTotal" : "invCalculatedUnit",
              )}
            </span>
            <span className="font-semibold tabular-nums">{preview || "—"}</span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("invFieldDate")}>
            {(props) => (
              <DateSelect
                id={props.id}
                value={date}
                onChange={setDate}
                maxYear={Number(localDate().slice(0, 4))}
              />
            )}
          </FormField>

          <FormField label={t("invFieldMethod")}>
            {(props) => (
              <Select
                {...props}
                value={method}
                onChange={(e) =>
                  setMethod(
                    e.target.value as (typeof ledgerPaymentMethods)[number],
                  )
                }
              >
                {ledgerPaymentMethods.map((code) => (
                  <option key={code} value={code}>
                    {t("invMethod_" + code)}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <datalist id="purchase-suppliers">
            {lists?.suppliers?.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </datalist>
          <FormField label={t("invFieldSupplier")}>
            {(props) => (
              <Input
                {...props}
                maxLength={120}
                list="purchase-suppliers"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
              />
            )}
          </FormField>

          <FormField label={t("invFieldReference")}>
            {(props) => (
              <Input
                {...props}
                maxLength={64}
                value={reference}
                onChange={(e) => setReference(e.target.value)}
              />
            )}
          </FormField>
        </div>

        <FormField label={t("invFieldReceipt")}>
          {(props) => (
            <input
              {...props}
              type="file"
              className="file-input file-input-bordered w-full"
              accept="image/*,.pdf"
              onChange={(e) => setReceipt(e.target.files?.[0] ?? null)}
            />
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
          <Button type="submit" className="btn-primary" disabled={busy}>
            {t(busy ? "invSaving" : "invSave")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
