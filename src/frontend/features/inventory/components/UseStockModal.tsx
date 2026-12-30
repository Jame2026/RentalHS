"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type {
  InventoryActionResult,
  InventoryRow,
} from "@/shared/types/inventory.types";
import { localDate } from "@/shared/utils/date";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";
import { compareQuantity, formatStock } from "@/shared/utils/stock";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import {
  errorMessageKey,
  fetchItemRooms,
  recordInventoryUsage,
} from "../api/inventory.api";

export function UseStockModal({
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
  const [rooms, setRooms] = useState<{ id: string; unit: string }[] | null>(
    null,
  );
  const [roomId, setRoomId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [date, setDate] = useState(() => localDate());
  const [purpose, setPurpose] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchItemRooms(item.id)
      .then((list) => {
        if (!active) return;
        setRooms(list);
        if (list[0]) setRoomId(list[0].id);
      })
      .catch((err) => {
        if (!active) return;
        setRooms([]);
        setError(t(errorMessageKey(err)));
      });
    return () => {
      active = false;
    };
  }, [item.id, t]);

  const cleanQty = fromKhmerNumber(quantity.trim());
  const overStock =
    /^\d{1,9}(\.\d{1,3})?$/.test(cleanQty) &&
    compareQuantity(cleanQty, item.quantity) > 0;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || overStock || !roomId) return;
    setError("");
    setBusy(true);
    try {
      const result = await recordInventoryUsage(item.id, {
        requestKey,
        roomId,
        quantity: quantity.trim(),
        date,
        purpose: purpose.trim(),
      });
      onSaved(result, "invUsageSaved");
    } catch (err) {
      setError(t(errorMessageKey(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={`${t("invUseInRoom")} · ${item.name}`} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        {error && <Alert>{error}</Alert>}

        <div className="flex items-center justify-between rounded-lg bg-base-200 px-3 py-2 text-sm">
          <span>
            {t("invProperty")}: <strong>{item.property}</strong>
          </span>
          <span className="tabular-nums">
            {t("invAvailable")}:{" "}
            <strong>
              {formatStock(item.quantity)} {item.unit}
            </strong>
          </span>
        </div>

        <FormField label={t("invFieldRoom")}>
          {(props) => (
            <Select
              {...props}
              value={roomId}
              disabled={!rooms || rooms.length === 0}
              required
              onChange={(e) => setRoomId(e.target.value)}
            >
              {rooms === null && <option value="">...</option>}
              {rooms && rooms.length === 0 && (
                <option value="">{t("invNoRooms")}</option>
              )}
              {rooms?.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.unit}
                </option>
              ))}
            </Select>
          )}
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={`${t("invFieldQuantity")} (${item.unit})`}
            error={overStock ? t("invErrorConflict") : undefined}
          >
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
        </div>

        <FormField label={t("invFieldPurpose")}>
          {(props) => (
            <Input
              {...props}
              maxLength={200}
              required
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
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
            disabled={busy || overStock || !roomId}
          >
            {t(busy ? "invSaving" : "invSave")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
