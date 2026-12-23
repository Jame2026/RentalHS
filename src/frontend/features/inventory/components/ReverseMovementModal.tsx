"use client";
import { useChoices } from "./FieldOptions";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type {
  InventoryActionResult,
  MovementRow,
} from "@/shared/types/inventory.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import {
  errorMessageKey,
  transferInventory,
  reverseInventoryMovement,
} from "../api/inventory.api";

export function ReverseMovementModal({
  returning = false,
  propertyId,
  from,
  itemId,
  movement,
  onClose,
  onSaved,
}: {
  returning?: boolean;
  propertyId?: string;
  from?: string;
  itemId: string;
  movement?: MovementRow;
  onClose: () => void;
  onSaved: (result: InventoryActionResult, noticeKey: string) => void;
}) {
  const t = useTranslations();
  const { data: lists } = useChoices(propertyId ?? "");
  const [requestKey] = useState(() => crypto.randomUUID());
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !reason.trim()) return;
    setError("");
    setBusy(true);
    try {
      const result = !movement
        ? await transferInventory(itemId, requestKey, from ?? "", reason.trim())
        : await reverseInventoryMovement(
            itemId,
            movement.id,
            {
              requestKey,
              reason: reason.trim(),
            },
            returning,
          );
      onSaved(result, returning || !movement ? "invSaved" : "invReversalSaved");
    } catch (err) {
      setError(t(errorMessageKey(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t(
        !movement ? "invTransfer" : returning ? "invReturn" : "invReverseTitle",
      )}
      onClose={onClose}
    >
      <form onSubmit={submit} className="grid gap-4">
        <Alert tone="info">
          {t(
            !movement
              ? "invTransferHint"
              : returning
                ? "invReturnHint"
                : "invReverseHint",
          )}
        </Alert>
        {error && <Alert>{error}</Alert>}
        <datalist id="destinations">
          {(lists?.locations ?? [t("invStore"), t("invCloset")])
            .filter((v) => v !== from)
            .map((v) => (
              <option key={v}>{v}</option>
            ))}
        </datalist>
        <FormField label={t(!movement ? "invDestination" : "invFieldReason")}>
          {(props) => (
            <Input
              {...props}
              list={movement ? undefined : "destinations"}
              maxLength={movement ? 200 : 100}
              required
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          )}
        </FormField>
        <div className="flex justify-end gap-2 pt-2">
          <Button className="btn-ghost" onClick={onClose} disabled={busy}>
            {t("invCancel")}
          </Button>
          <Button
            type="submit"
            className={returning || !movement ? "btn-primary" : "btn-error"}
            disabled={busy || !reason.trim()}
          >
            {t(
              busy
                ? "invSaving"
                : !movement
                  ? "invTransfer"
                  : returning
                    ? "invReturn"
                    : "invReverse",
            )}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
