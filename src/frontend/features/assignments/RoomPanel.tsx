"use client";
import Link from "next/link";
import type { ReactNode } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import type {
  AssignmentRoom,
  RoomAssignmentsView,
} from "@/shared/types/room-assignment.types";
import type { ContractDetail } from "@/shared/types/contract.types";
import { formatDay } from "@/shared/utils/date";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { localName } from "@/shared/utils/localized";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { Skeleton } from "@/frontend/components/ui/Skeleton";
import { assignmentErrorKey, assignmentsApi } from "./assignments.api";
import { DaysLeft, StatusBadge, useTypeName } from "./RoomParts";
import { FormFooter } from "./FormParts";
import { MoveInForm } from "./MoveInForm";
import { MoveOutForm } from "./MoveOutForm";
import { TransferForm } from "./TransferForm";

export type PanelAction =
  "moveIn" | "transfer" | "moveOut" | "maintenance" | null;

const titles = {
  moveIn: "asnMoveIn",
  transfer: "asnTransfer",
  moveOut: "asnMoveOut",
  maintenance: "asnToMaintenance",
} as const;

export function RoomPanel({
  view,
  room,
  action,
  onAction,
  onSaved,
}: {
  view: RoomAssignmentsView;
  room: AssignmentRoom;
  action: PanelAction;
  onAction: (action: PanelAction) => void;
  // The room to show next.
  onSaved: (roomId: string) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const typeName = useTypeName();
  const { stay, status } = room;
  const free = view.rooms.filter((row) => row.status === "available");
  const cancel = () => onAction(null);
  const rent = formatLedgerMoney(room.rentMinor, room.currency);
  const reading = (last: AssignmentRoom["water"]) => last?.value ?? "—";

  const rows: [label: string, value: ReactNode][] = stay
    ? [
        [t("tenant"), localName(stay.tenant, stay.tenantKm, locale) || "—"],
        [t("asnPeople"), peopleOf(room)],
        [t("conMoveIn"), formatDay(stay.startDate, locale)],
        [
          t("asnContractEnds"),
          stay.endDate ? (
            <>
              <span className="block">{formatDay(stay.endDate, locale)}</span>
              <DaysLeft days={stay.daysLeft} />
            </>
          ) : (
            t("conOpenEnded")
          ),
        ],
        ...(stay.depositMinor === null
          ? []
          : [
              [
                t("conDeposit"),
                formatLedgerMoney(stay.depositMinor, room.currency),
              ] as [string, ReactNode],
            ]),
      ]
    : [
        [t("tenant"), "—"],
        [t("asnPeople"), peopleOf(room)],
      ];

  return (
    <section aria-labelledby="asn-panel" className="panel grid gap-4 p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            id="asn-panel"
            tabIndex={-1}
            className="text-lg font-semibold outline-none khmer-safe"
          >
            {t("asnRoomTitle", { room: room.unit })}
            {action && ` · ${t(titles[action])}`}
          </h2>
          <p className="text-sm text-secondary-text khmer-safe">
            {room.type
              ? t("asnPerMonth", { type: typeName(room.type), rent })
              : t("asnRentOnly", { rent })}
          </p>
        </div>
        <StatusBadge status={status} />
      </div>

      {!action && (
        <>
          <dl className="divide-y divide-base-300 text-sm">
            {(
              [
                ...rows,
                [t("asnElectricityMeter"), reading(room.electricity)],
                [t("asnWaterMeter"), reading(room.water)],
              ] as typeof rows
            ).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-2.5">
                <dt className="text-secondary-text khmer-safe">{label}</dt>
                <dd className="min-w-0 break-words text-right font-semibold tabular-nums khmer-safe">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <div className="grid grid-cols-2 gap-2">
            {view.can.manage && status === "occupied" && (
              <>
                <Button onClick={() => onAction("transfer")}>
                  {t("asnTransfer")}
                </Button>
                <Button
                  className="btn-primary"
                  onClick={() => onAction("moveOut")}
                >
                  {t("asnMoveOut")}
                </Button>
              </>
            )}
            {view.can.manage && status === "available" && (
              <>
                <Button onClick={() => onAction("maintenance")}>
                  {t("asnToMaintenance")}
                </Button>
                <Button
                  className="btn-primary"
                  onClick={() => onAction("moveIn")}
                >
                  {t("asnMoveIn")}
                </Button>
              </>
            )}
            {view.can.manage && status === "maintenance" && (
              <Button
                className="btn-primary col-span-2"
                onClick={() => onAction("maintenance")}
              >
                {t("asnMarkAvailable")}
              </Button>
            )}
            {view.can.contracts && stay && (
              <Link
                className="btn btn-ghost col-span-2"
                href={`/${locale}/contracts/${encodeURIComponent(stay.contractId)}`}
              >
                {t("asnViewContract")}
              </Link>
            )}
          </div>
        </>
      )}

      {action === "moveIn" && (
        <MoveInForm
          rooms={free}
          initialRoomId={room.id}
          waiting={view.waiting}
          today={view.today}
          onCancel={cancel}
          onSaved={onSaved}
        />
      )}
      {action === "maintenance" && (
        <MaintenanceForm
          room={room}
          onCancel={cancel}
          onSaved={() => onSaved(room.id)}
        />
      )}
      {stay && (action === "transfer" || action === "moveOut") && (
        <WithContract id={stay.contractId}>
          {(contract) =>
            action === "transfer" ? (
              <TransferForm
                room={{ ...room, stay }}
                rooms={free}
                contract={contract}
                today={view.today}
                onCancel={cancel}
                onSaved={onSaved}
              />
            ) : (
              <MoveOutForm
                contract={contract}
                today={view.today}
                onCancel={cancel}
                onSaved={() => onSaved(room.id)}
              />
            )
          }
        </WithContract>
      )}
    </section>
  );
}

export const peopleOf = ({ stay, capacity }: AssignmentRoom) =>
  `${stay?.people ?? 0}${capacity === null ? "" : " / " + capacity}`;

// The forms need the meters and the deposit held, as they are now.
function WithContract({
  id,
  children,
}: {
  id: string;
  children: (contract: ContractDetail) => ReactNode;
}) {
  const t = useTranslations();
  const contract = useQuery({
    queryKey: ["assignment-contract", id],
    queryFn: () => assignmentsApi.contract(id),
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  if (contract.isPending) return <Skeleton className="h-64" />;
  if (contract.error)
    return (
      <Alert>
        <span className="khmer-safe">
          {t(assignmentErrorKey(contract.error))}
        </span>
        <Button className="btn-sm" onClick={() => void contract.refetch()}>
          {t("depRetry")}
        </Button>
      </Alert>
    );
  return children(contract.data);
}

function MaintenanceForm({
  room,
  onCancel,
  onSaved,
}: {
  room: AssignmentRoom;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations();
  const start = room.status !== "maintenance";
  const save = useMutation({
    mutationFn: () => assignmentsApi.maintenance(room.id, start),
    onSuccess: onSaved,
  });
  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!save.isPending) save.mutate();
      }}
    >
      <p className="khmer-safe">
        {t(start ? "asnMaintenanceAsk" : "asnAvailableAsk")}
      </p>
      <FormFooter
        error={save.error}
        disabled={false}
        pending={save.isPending}
        onCancel={onCancel}
      />
    </form>
  );
}
