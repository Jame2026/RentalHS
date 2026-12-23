"use client";
import { assetCategoryLabel } from "@/shared/schemas/asset.schema";
import Image from "next/image";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import {
  assetLocationTypes,
  assetTransferReasons,
  type AssetLocationType,
} from "@/shared/schemas/asset.schema";
import type { AssetRow } from "@/shared/types/asset.types";
import { Alert } from "@/frontend/components/ui/Alert";
import { Badge } from "@/frontend/components/ui/Badge";
import { Button } from "@/frontend/components/ui/Button";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Modal } from "@/frontend/components/ui/Modal";
import { Select } from "@/frontend/components/ui/Select";
import { TrashIcon, ArrowRightIcon } from "@/frontend/lib/icons";
import { deleteAssetRecord, transferAssetRecord } from "../api/asset.api";
import type { AssetRoomOption } from "./AssetFormModal";

type AssetDialog =
  | { kind: "transfer"; asset: AssetRow }
  | { kind: "delete"; asset: AssetRow }
  | null;

export const conditionTone: Record<
  AssetRow["condition"],
  "success" | "info" | "warning" | "error"
> = {
  NEW: "success",
  GOOD: "success",
  FAIR: "info",
  DAMAGED: "warning",
  BROKEN: "error",
  LOST: "error",
};

export function AssetsPanel({
  assets,
  rooms,
  canManage,
  onChanged,
}: {
  assets: AssetRow[];
  rooms: AssetRoomOption[];
  canManage: boolean;
  onChanged: (noticeKey: string) => void;
}) {
  const t = useTranslations();
  const [dialog, setDialog] = useState<AssetDialog>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const term = query.trim().toLowerCase();
  const rows = term
    ? assets.filter((a) =>
        [
          a.name,
          a.assetTag ?? "",
          a.serialNumber ?? "",
          a.roomUnit ?? "",
          a.locationDetail ?? "",
          assetCategoryLabel(a.category, t),
        ].some((v) => v.toLowerCase().includes(term)),
      )
    : assets;

  async function confirmDelete(asset: AssetRow) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await deleteAssetRecord(asset.id);
      setDialog(null);
      onChanged("assetDeleted");
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setError(
        t(code === "CONFLICT" ? "assetDeleteBlocked" : "invErrorFailed"),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      aria-label={t("assetSectionTitle")}
      className="panel min-w-0 overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold khmer-safe">
            {t("assetSectionTitle")} ({assets.length})
          </h2>
          <p className="text-xs text-secondary-text khmer-safe">
            {t("assetSectionSubtitle")}
          </p>
        </div>
        <Input
          type="search"
          className="w-full sm:w-64"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("search")}
          aria-label={t("search")}
        />
      </div>

      <div className="overflow-x-auto border-t border-base-300">
        {rows.length ? (
          <table className="table min-w-[760px] text-sm">
            <thead>
              <tr className="bg-base-200">
                <th>{t("assetFieldName")}</th>
                <th>{t("invFieldCategory")}</th>
                <th>{t("assetFieldLocationType")}</th>
                <th className="text-right">{t("invFieldQuantity")}</th>
                <th>{t("assetFieldCondition")}</th>
                <th>{t("assetFieldStatus")}</th>
                {canManage && (
                  <th className="text-right">{t("invColActions")}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {rows.map((asset) => (
                <tr key={asset.id} className="hover:bg-base-200">
                  <td>
                    {asset.photoUrls?.[0]?.startsWith(
                      "data:image/jpeg;base64,",
                    ) && (
                      <Image
                        unoptimized
                        src={asset.photoUrls[0]}
                        alt=""
                        width={48}
                        height={48}
                      />
                    )}
                    <span className="font-medium khmer-safe">{asset.name}</span>
                    {asset.nextServiceDate && (
                      <span className="block text-sm">
                        {t("invServiceDue")} {asset.nextServiceDate}
                      </span>
                    )}
                    {(asset.assetTag || asset.serialNumber) && (
                      <span className="block text-xs text-secondary-text">
                        {[asset.assetTag, asset.serialNumber]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    )}
                  </td>
                  <td className="khmer-safe">
                    {assetCategoryLabel(asset.category, t)}
                  </td>
                  <td className="khmer-safe">
                    {asset.locationType === "ROOM"
                      ? `${t("assetLocation_ROOM")}: ${asset.roomUnit ?? "—"}`
                      : `${t("assetLocation_" + asset.locationType)}: ${asset.locationDetail ?? "—"}`}
                  </td>
                  <td className="text-right tabular-nums">{asset.quantity}</td>
                  <td>
                    <Badge tone={conditionTone[asset.condition]}>
                      {t("assetCondition_" + asset.condition)}
                    </Badge>
                  </td>
                  <td className="whitespace-nowrap khmer-safe">
                    {t("assetStatus_" + asset.trackingStatus)}
                  </td>
                  {canManage && (
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1">
                        {asset.trackingStatus !== "DISPOSED" && (
                          <Button
                            className="btn-xs btn-square border-base-300 bg-base-100"
                            aria-label={t("assetTransfer")}
                            title={t("assetTransfer")}
                            onClick={() => {
                              setError("");
                              setDialog({ kind: "transfer", asset });
                            }}
                          >
                            <ArrowRightIcon
                              aria-hidden="true"
                              className="size-3.5"
                            />
                          </Button>
                        )}
                        <Button
                          className="btn-xs btn-square border-base-300 bg-base-100 text-error-text"
                          aria-label={t("propDelete")}
                          title={t("propDelete")}
                          onClick={() => {
                            setError("");
                            setDialog({ kind: "delete", asset });
                          }}
                        >
                          <TrashIcon aria-hidden="true" className="size-3.5" />
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <EmptyState>{t("assetEmpty")}</EmptyState>
        )}
      </div>

      {dialog?.kind === "transfer" && (
        <TransferAssetModal
          asset={dialog.asset}
          rooms={rooms.filter((r) => r.propertyId === dialog.asset.propertyId)}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            onChanged("assetTransferred");
          }}
        />
      )}

      {dialog?.kind === "delete" && (
        <Modal
          title={t("assetDeleteTitle", { name: dialog.asset.name })}
          onClose={() => !busy && setDialog(null)}
        >
          {error && <Alert>{error}</Alert>}
          <p className="text-sm khmer-safe">{t("assetDeleteConfirm")}</p>
          <div className="flex justify-end gap-2">
            <Button
              className="btn-ghost"
              disabled={busy}
              onClick={() => setDialog(null)}
            >
              {t("invCancel")}
            </Button>
            <Button
              className="btn-error"
              disabled={busy}
              onClick={() => confirmDelete(dialog.asset)}
            >
              {t(busy ? "invSaving" : "propDelete")}
            </Button>
          </div>
        </Modal>
      )}
    </section>
  );
}

function TransferAssetModal({
  asset,
  rooms,
  onClose,
  onDone,
}: {
  asset: AssetRow;
  rooms: AssetRoomOption[];
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useTranslations();
  const [toLocationType, setToLocationType] =
    useState<AssetLocationType>("STORAGE");
  const [toRoomId, setToRoomId] = useState(rooms[0]?.id ?? "");
  const [toLocationDetail, setToLocationDetail] = useState("");
  const [quantityMoved, setQuantityMoved] = useState("1");
  const [reason, setReason] =
    useState<(typeof assetTransferReasons)[number]>("ROOM_SWAP");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await transferAssetRecord(asset.id, {
        quantityMoved:
          asset.trackingMode === "INDIVIDUAL" ? 1 : Number(quantityMoved || 1),
        toLocationType,
        toRoomId: toLocationType === "ROOM" ? toRoomId || null : null,
        toLocationDetail:
          toLocationType === "ROOM" ? null : toLocationDetail.trim() || null,
        reason,
        notes: notes.trim() || null,
      });
      onDone();
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      setError(
        t(
          code === "CONFLICT"
            ? "assetConflict"
            : code === "INVALID_INPUT"
              ? "assetInvalid"
              : "invErrorFailed",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t("assetTransferTitle", { name: asset.name })}
      onClose={onClose}
    >
      <form onSubmit={submit} className="grid gap-4">
        {error && <Alert>{error}</Alert>}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("assetFieldLocationType")}>
            {(props) => (
              <Select
                {...props}
                className="w-full"
                value={toLocationType}
                onChange={(e) =>
                  setToLocationType(e.target.value as AssetLocationType)
                }
              >
                {assetLocationTypes.map((key) => (
                  <option key={key} value={key}>
                    {t("assetLocation_" + key)}
                  </option>
                ))}
              </Select>
            )}
          </FormField>

          {toLocationType === "ROOM" ? (
            <FormField label={t("invFieldRoom")}>
              {(props) => (
                <Select
                  {...props}
                  className="w-full"
                  value={toRoomId}
                  required
                  onChange={(e) => setToRoomId(e.target.value)}
                >
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.unit}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          ) : (
            <FormField label={t("assetFieldLocationDetail")}>
              {(props) => (
                <Input
                  {...props}
                  value={toLocationDetail}
                  maxLength={150}
                  required
                  onChange={(e) => setToLocationDetail(e.target.value)}
                />
              )}
            </FormField>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t("invFieldQuantity")}>
            {(props) => (
              <Input
                {...props}
                type="number"
                min={1}
                max={asset.quantity}
                disabled={asset.trackingMode === "INDIVIDUAL"}
                value={quantityMoved}
                onChange={(e) => setQuantityMoved(e.target.value)}
              />
            )}
          </FormField>

          <FormField label={t("invFieldReason")}>
            {(props) => (
              <Select
                {...props}
                className="w-full"
                value={reason}
                onChange={(e) =>
                  setReason(
                    e.target.value as (typeof assetTransferReasons)[number],
                  )
                }
              >
                {assetTransferReasons.map((key) => (
                  <option key={key} value={key}>
                    {t("assetReason_" + key)}
                  </option>
                ))}
              </Select>
            )}
          </FormField>
        </div>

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

        <div className="flex justify-end gap-2">
          <Button className="btn-ghost" onClick={onClose} disabled={busy}>
            {t("invCancel")}
          </Button>
          <Button type="submit" className="btn-primary" disabled={busy}>
            {t(busy ? "invSaving" : "assetTransfer")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
