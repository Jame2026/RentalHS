"use client";
import { useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import type { ContractDetail } from "@/shared/types/contract.types";
import type { AssignmentRoom } from "@/shared/types/room-assignment.types";
import type { PaymentMethod } from "./form";
import { formatDay } from "@/shared/utils/date";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { Alert } from "@/frontend/components/ui/Alert";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { assignmentErrorKey, assignmentsApi } from "./assignments.api";
import { readingProblem, useSettled } from "./form";
import {
  FormFooter,
  MethodField,
  ReadingField,
  Summary,
  type SummaryRow,
} from "./FormParts";
import { billRows } from "./bill-rows";

const lastOf = (meter: ContractDetail["meters"][number]) =>
  meter.value !== null && meter.date
    ? { value: meter.value, date: meter.date }
    : null;

export function TransferForm({
  room,
  rooms,
  contract,
  today,
  onCancel,
  onSaved,
}: {
  room: AssignmentRoom & { stay: NonNullable<AssignmentRoom["stay"]> };
  // Rooms that are free now.
  rooms: AssignmentRoom[];
  contract: ContractDetail;
  today: string;
  onCancel: () => void;
  onSaved: (roomId: string) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { stay, currency } = room;
  const [requestKey] = useState(() => crypto.randomUUID());
  const [roomId, setRoomId] = useState("");
  const [date, setDate] = useState(today);
  const [finals, setFinals] = useState<Record<string, string>>({});
  const [starts, setStarts] = useState({ electricity: "", water: "" });
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const next = rooms.find((row) => row.id === roomId);

  const tooSmall =
    !!next && next.capacity !== null && stay.people > next.capacity;
  const otherCurrency = !!next && next.currency !== currency;
  const dateWrong = !date || date > today || date < contract.startDate;
  const over = !!contract.endDate && contract.endDate < date;
  const finalWrong = contract.meters.some((meter) =>
    readingProblem(finals[meter.id] ?? "", lastOf(meter), date),
  );
  const startWrong =
    !next ||
    (["electricity", "water"] as const).some((kind) =>
      readingProblem(
        starts[kind],
        next[kind],
        date,
        kind === "electricity" || next.waterMetered,
      ),
    );
  const valid =
    !!next &&
    !tooSmall &&
    !otherCurrency &&
    !dateWrong &&
    !over &&
    !finalWrong &&
    !startWrong;

  const input = {
    roomId,
    date,
    readings: contract.meters.map((meter) => ({
      meterId: meter.id,
      value: finals[meter.id] ?? "",
    })),
    ...starts,
    method,
  };
  const settled = useSettled({ input, valid });
  const preview = useQuery({
    queryKey: ["transfer-preview", stay.id, settled.value.input],
    queryFn: () => assignmentsApi.previewTransfer(stay.id, settled.value.input),
    enabled: valid && settled.value.valid,
    placeholderData: keepPreviousData,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const result = valid ? preview.data : undefined;
  const busy = settled.waiting || preview.isFetching;
  const save = useMutation({
    mutationFn: () =>
      assignmentsApi.transfer(stay.id, {
        ...input,
        requestKey,
        expected: {
          invoiceMinor: result!.invoiceMinor,
          depositMinor: result!.depositMinor,
        },
      }),
    onSuccess: () => onSaved(roomId),
    onError: () => void preview.refetch(),
  });
  const ready = !!result && !busy && !preview.error && !result.issues.length;
  const money = (minor: string | bigint) => formatLedgerMoney(minor, currency);
  const deposit = BigInt(result?.depositMinor ?? "0");
  const rows: SummaryRow[] = result
    ? [
        [
          t("asnRentChange"),
          `${money(result.oldRentMinor)} → ${money(result.newRentMinor)}`,
        ],
        [t("asnRentFrom"), formatDay(result.rentFrom, locale)],
        ...billRows(result.lines, currency, t),
        [t("asnOldInvoice"), money(result.invoiceMinor)],
        [
          t(deposit < 0n ? "asnDepositReturn" : "asnDepositAdd"),
          money(deposit < 0n ? -deposit : deposit),
        ],
      ]
    : [];

  if (!rooms.length) return <Alert tone="info">{t("asnNoFreeRooms")}</Alert>;
  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (ready && !save.isPending) save.mutate();
      }}
    >
      <FormField
        label={t("asnNewRoom")}
        error={
          (tooSmall &&
            t("asnTooSmall", {
              capacity: String(next?.capacity ?? ""),
              people: String(stay.people),
            })) ||
          (otherCurrency && t("asnOtherCurrency"))
        }
      >
        {(field) => (
          <Select
            className="w-full"
            value={roomId}
            onChange={(event) => {
              setRoomId(event.target.value);
              setStarts({ electricity: "", water: "" });
            }}
            {...field}
          >
            <option value="">{t("asnChooseRoom")}</option>
            {rooms.map((row) => (
              <option key={row.id} value={row.id}>
                {row.unit} · {formatLedgerMoney(row.rentMinor, row.currency)}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      <FormField
        label={t("asnTransferDate")}
        error={
          (dateWrong && t("asnDateFuture")) || (over && t("asnContractOver"))
        }
      >
        {(field) => (
          <DateSelect
            id={field.id}
            value={date}
            onChange={setDate}
            minYear={Math.max(1990, Number(contract.startDate.slice(0, 4)) - 1)}
            maxYear={Number(today.slice(0, 4))}
          />
        )}
      </FormField>
      <h3 className="font-semibold khmer-safe">
        {t("asnFinalOf", { room: room.unit })}
      </h3>
      {contract.meters.map((meter) => (
        <ReadingField
          key={meter.id}
          label={t("asnFinal_" + meter.utility)}
          value={finals[meter.id] ?? ""}
          onChange={(value) => setFinals({ ...finals, [meter.id]: value })}
          last={lastOf(meter)}
          date={date}
        />
      ))}
      {next && (
        <>
          <h3 className="font-semibold khmer-safe">
            {t("asnStartOf", { room: next.unit })}
          </h3>
          {(["electricity", "water"] as const).map((kind) => (
            <ReadingField
              key={kind}
              label={t("asnStart_" + kind)}
              value={starts[kind]}
              onChange={(value) => setStarts({ ...starts, [kind]: value })}
              last={next[kind]}
              date={date}
              required={kind === "electricity" || next.waterMetered}
            />
          ))}
        </>
      )}
      <MethodField
        label={t("asnDepositMethod")}
        value={method}
        onChange={setMethod}
      />
      {result ? (
        <Summary rows={rows} busy={busy} />
      ) : (
        <p className="text-sm text-secondary-text khmer-safe">
          {t(valid && !preview.error ? "asnWorking" : "asnFillIn")}
        </p>
      )}
      {result?.issues.map((issue) => (
        <Alert key={issue}>{t("conIssue_" + issue)}</Alert>
      ))}
      {valid && preview.error && !save.error && (
        <Alert>{t(assignmentErrorKey(preview.error))}</Alert>
      )}
      <FormFooter
        error={save.error}
        disabled={!ready}
        pending={save.isPending}
        onCancel={onCancel}
      />
    </form>
  );
}
