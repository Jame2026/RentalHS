"use client";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import type { Rental } from "@/shared/schemas/room.schema";
import { Modal } from "@/frontend/components/ui/Modal";
import { Button } from "@/frontend/components/ui/Button";
import { Select } from "@/frontend/components/ui/Select";
import { Alert } from "@/frontend/components/ui/Alert";
import { useAuth } from "@/frontend/hooks/useAuth";
import { downloadInvoice } from "../downloadInvoice";

// The server confirms the room lies in a property where the user may bill.
export function GenerateBillingModal({
  rows,
  onClose,
}: {
  rows: Rental[];
  onClose: () => void;
}) {
  const t = useTranslations();
  const { demo } = useAuth();
  const occupied = rows.filter((row) => row.tenant);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<"done" | "failed" | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = String(new FormData(event.currentTarget).get("room"));
    const row = occupied.find((r) => r.id === id);
    if (!row) return;
    setBusy(true);
    setResult(null);
    try {
      await downloadInvoice(row, demo);
      setResult("done");
    } catch {
      setResult("failed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={t("generateBilling")} onClose={onClose}>
      {occupied.length ? (
        <form className="grid gap-4" onSubmit={submit}>
          <p className="text-secondary-text">{t("billingHelp")}</p>
          <label className="grid gap-1">
            {t("chooseRoom")}
            <Select name="room" className="w-full">
              {occupied.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.unit} · {row.tenant}
                </option>
              ))}
            </Select>
          </label>
          <div>
            {result === "done" && (
              <Alert tone="success">{t("billingDone")}</Alert>
            )}
            {result === "failed" && <Alert>{t("pdf")}</Alert>}
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={onClose}>{t("close")}</Button>
            <Button type="submit" className="btn-primary" disabled={busy}>
              {t("generatePdf")}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <Alert>{t("noOccupied")}</Alert>
          <div className="flex justify-end">
            <Button onClick={onClose}>{t("close")}</Button>
          </div>
        </>
      )}
    </Modal>
  );
}
