"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type {
  ContractActionResult,
  ContractDetail,
  ContractOccupant,
} from "@/shared/types/contract.types";
import { formatLedgerDate } from "@/shared/utils/ledger-text";
import { Badge } from "@/frontend/components/ui/Badge";
import { Button } from "@/frontend/components/ui/Button";
import { EmptyState } from "@/frontend/components/ui/EmptyState";
import {
  ArrowRightStartOnRectangleIcon,
  EyeIcon,
  PencilSquareIcon,
  PlusIcon,
} from "@/frontend/lib/icons";
import { contractErrorKey, contractsApi } from "../api/contracts.api";
import { ContractCard } from "./ContractCard";
import { CapacityModal, MoveOutModal, OccupantModal } from "./OccupantModals";

type Dialog =
  | { kind: "add" }
  | { kind: "capacity" }
  | { kind: "edit" | "moveOut"; occupant: ContractOccupant };

const columns = [
  "conName",
  "conRelationship",
  "conContact",
  "conBirthDate",
  "conIdNumber",
  "conStay",
];
const action = "btn btn-ghost btn-square btn-sm size-9";
const note = "px-4 pb-3 text-sm text-secondary-text khmer-safe sm:px-5";

export function OccupantsCard({
  contract,
  onSaved,
}: {
  contract: ContractDetail;
  onSaved: (result: ContractActionResult) => void;
}) {
  const t = useTranslations();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const { can, capacity, occupantCount, room, occupants, state } = contract;
  const live =
    state === "active" ||
    state === "scheduled" ||
    (state === "expired" && !contract.movedOutOn);
  const manages = can.manage && live;
  const full = capacity !== null && occupantCount >= capacity;
  const current = String(occupantCount);
  const close = () => setDialog(null);
  const modal = {
    contract,
    onClose: close,
    onSaved: (result: ContractActionResult) => {
      close();
      onSaved(result);
    },
  };
  return (
    <ContractCard
      title={t("conOccupants")}
      subtitle={
        capacity === null
          ? t("conOccupantsNoLimit", { current, room })
          : t("conOccupantsOf", { current, capacity: String(capacity), room })
      }
      actions={
        manages && (
          <>
            <Button
              className="btn-ghost btn-sm h-9"
              onClick={() => setDialog({ kind: "capacity" })}
            >
              {t("conCapacity")}
            </Button>
            <Button
              className="btn-primary btn-sm h-9"
              disabled={full}
              onClick={() => setDialog({ kind: "add" })}
            >
              <PlusIcon aria-hidden="true" className="size-4" />
              {t("conAddOccupant")}
            </Button>
          </>
        )
      }
    >
      {manages && full && <p className={note}>{t("conRoomFull")}</p>}
      {state === "scheduled" && (
        <p className={note}>{t("conOccupantsWaiting")}</p>
      )}
      <div className="border-t border-base-300">
        {occupants.length ? (
          <div className="overflow-x-auto">
            <table className="table min-w-[700px] text-sm [&_td]:px-3 [&_th]:px-3">
              <caption className="sr-only">{t("conOccupants")}</caption>
              <thead className="bg-base-200 text-xs text-secondary-text">
                <tr>
                  {[...columns, ...(manages ? ["conActions"] : [])].map(
                    (key) => (
                      <th
                        key={key}
                        scope="col"
                        className="caps whitespace-nowrap font-semibold khmer-safe"
                      >
                        {t(key)}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {occupants.map((row) => (
                  <tr key={row.id}>
                    <td className="min-w-24 font-medium khmer-safe">
                      {row.name}
                    </td>
                    <td className="khmer-safe">
                      {row.tenantId
                        ? t("conRelation_tenant")
                        : row.relationship}
                    </td>
                    <td className="whitespace-nowrap">{row.contact ?? "—"}</td>
                    <td className="whitespace-nowrap tabular-nums">
                      {row.birthDate ? formatLedgerDate(row.birthDate) : "—"}
                    </td>
                    <td className="whitespace-nowrap tabular-nums">
                      <IdNumber
                        contractId={contract.id}
                        occupant={row}
                        canReveal={can.revealId}
                      />
                    </td>
                    <td className="whitespace-nowrap tabular-nums">
                      {formatLedgerDate(row.stayFrom)} –
                      <br />
                      {row.movedOutOn
                        ? formatLedgerDate(row.movedOutOn)
                        : t("conNow")}
                      {row.movedOutOn && (
                        <Badge tone="neutral" className="ml-2 h-auto min-h-5">
                          {t("conMovedOut")}
                        </Badge>
                      )}
                    </td>
                    {manages && (
                      <td>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            className={action}
                            title={t("conEditOccupant")}
                            aria-label={`${t("conEditOccupant")}: ${row.name}`}
                            onClick={() =>
                              setDialog({ kind: "edit", occupant: row })
                            }
                          >
                            <PencilSquareIcon
                              aria-hidden="true"
                              className="size-5"
                            />
                          </button>
                          {/* The tenant leaves through checkout. */}
                          {!row.movedOutOn && !row.tenantId && (
                            <button
                              type="button"
                              className={action}
                              title={t("conMarkMovedOut")}
                              aria-label={`${t("conMarkMovedOut")}: ${row.name}`}
                              onClick={() =>
                                setDialog({ kind: "moveOut", occupant: row })
                              }
                            >
                              <ArrowRightStartOnRectangleIcon
                                aria-hidden="true"
                                className="size-5"
                              />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState>{t("conNoOccupants")}</EmptyState>
        )}
      </div>
      {dialog?.kind === "add" && <OccupantModal {...modal} />}
      {dialog?.kind === "capacity" && <CapacityModal {...modal} />}
      {dialog?.kind === "edit" && (
        <OccupantModal {...modal} occupant={dialog.occupant} />
      )}
      {dialog?.kind === "moveOut" && (
        <MoveOutModal {...modal} occupant={dialog.occupant} />
      )}
    </ContractCard>
  );
}

// The full number is fetched only when asked for, and each look is recorded.
function IdNumber({
  contractId,
  occupant,
  canReveal,
}: {
  contractId: string;
  occupant: ContractOccupant;
  canReveal: boolean;
}) {
  const t = useTranslations();
  const show = useMutation({
    mutationFn: () => contractsApi.revealId(contractId, occupant.id),
    gcTime: 0,
  });
  if (!occupant.idMasked) return "—";
  if (show.data) return show.data.idNumber;
  const label = t("conIdShow", { name: occupant.name });
  return (
    <>
      <span className="inline-flex items-center gap-1">
        {occupant.idMasked}
        {canReveal && (
          <button
            type="button"
            className={action}
            title={label}
            aria-label={label}
            disabled={show.isPending}
            onClick={() => show.mutate()}
          >
            <EyeIcon aria-hidden="true" className="size-4" />
          </button>
        )}
      </span>
      {show.error && (
        <span role="alert" className="block text-error-text">
          {t(contractErrorKey(show.error))}
        </span>
      )}
    </>
  );
}
