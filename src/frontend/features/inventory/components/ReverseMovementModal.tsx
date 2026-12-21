"use client";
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
import { errorMessageKey, reverseInventoryMovement } from "../api/inventory.api";

export function ReverseMovementModal({
  itemId,
  movement,
  onClose,
  onSaved,
}: {
  itemId: string;
  movement: MovementRow;
  onClose: () => void;
  onSaved: (result: InventoryActionResult, noticeKey: string) => void;
}) {
  const t = useTranslations();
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
      const result = await reverseInventoryMovement(itemId, movement.id, {
        requestKey,
        reason: reason.trim(),
      });
      onSaved(result, "invReversalSaved");
    } catch (err) {
      setError(t(errorMessageKey(err)));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={t("invReverseTitle")} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4">
        <Alert tone="info">{t("invReverseHint")}</Alert>
        {error && <Alert>{error}</Alert>}
        <FormField label={t("invFieldReason")}>
          {(props) => (
            <Input
              {...props}
              maxLength={200}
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
            className="btn-error"
            disabled={busy || !reason.trim()}
          >
            {t(busy ? "invSaving" : "invReverse")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
