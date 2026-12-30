"use client";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { phone as phoneSchema } from "@/shared/schemas/tenant-registration.schema";
import type { AssignmentRoom } from "@/shared/types/room-assignment.types";
import type { UnassignedTenant } from "@/shared/types/tenant-profile.types";
import type { PaymentMethod } from "./form";
import { lastDayAfter } from "@/shared/utils/contract";
import { formatDay } from "@/shared/utils/date";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { localName } from "@/shared/utils/localized";
import { fromKhmerNumber } from "@/shared/utils/khmer-number";
import { DateSelect } from "@/frontend/components/ui/DateSelect";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { Select } from "@/frontend/components/ui/Select";
import { parseZero } from "@/frontend/features/contracts/components/settlement";
import {
  parseTyped,
  toTyped,
} from "@/frontend/features/deposits/components/deposit-amount";
import { assignmentsApi } from "./assignments.api";
import { FormFooter, MethodField, ReadingField, Summary } from "./FormParts";
import { readingProblem } from "./form";

const whole = (value: string, max: number) => {
  const text = fromKhmerNumber(value.trim());
  const number = /^\d{1,2}$/.test(text) ? Number(text) : 0;
  return number >= 1 && number <= max ? number : null;
};

export function MoveInForm({
  rooms,
  initialRoomId,
  waiting,
  today,
  onCancel,
  onSaved,
}: {
  // Rooms that are free now.
  rooms: AssignmentRoom[];
  initialRoomId: string;
  waiting: UnassignedTenant[];
  today: string;
  onCancel: () => void;
  onSaved: (roomId: string) => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [requestKey] = useState(() => crypto.randomUUID());
  const [roomId, setRoomId] = useState(initialRoomId);
  const room = rooms.find((row) => row.id === roomId) ?? rooms[0];
  const { currency } = room;
  const [search, setSearch] = useState("");
  // Empty is a new tenant.
  const [tenantId, setTenantId] = useState(waiting[0]?.tenantId ?? "");
  const [person, setPerson] = useState({ name: "", nameKm: "", phone: "" });
  const [startDate, setStartDate] = useState(today);
  const [months, setMonths] = useState("12");
  const [people, setPeople] = useState("1");
  // Suggested by the room until the user types something else.
  const [typed, setTyped] = useState<{
    rent?: string;
    deposit?: string;
    advance?: string;
  }>({});
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [readings, setReadings] = useState({ electricity: "", water: "" });

  const rent = typed.rent ?? toTyped(room.rentMinor, currency);
  const deposit = typed.deposit ?? toTyped(room.depositMinor, currency);
  const advance = typed.advance ?? rent;
  const rentMinor = parseTyped(rent, currency);
  const depositMinor = parseZero(deposit, currency);
  const advanceMinor = parseZero(advance, currency);
  const length = whole(months, 60);
  const count = whole(people, 50);
  const tooMany =
    count !== null && room.capacity !== null && count > room.capacity;
  const dateWrong = !startDate || startDate > today;
  const phoneWrong = !phoneSchema.safeParse(person.phone).success;
  const required = { electricity: true, water: room.waterMetered };
  const readingsFit = (["electricity", "water"] as const).every(
    (kind) =>
      !readingProblem(readings[kind], room[kind], startDate, required[kind]),
  );
  const valid =
    (tenantId || (person.name.trim() && !phoneWrong)) &&
    !dateWrong &&
    length !== null &&
    count !== null &&
    !tooMany &&
    rentMinor !== null &&
    depositMinor !== null &&
    advanceMinor !== null &&
    readingsFit;

  const save = useMutation({
    mutationFn: () =>
      assignmentsApi.moveIn({
        requestKey,
        roomId: room.id,
        tenantId,
        ...(tenantId ? { name: "", nameKm: "", phone: "" } : person),
        startDate,
        months: length!,
        people: count!,
        rent: rent.trim(),
        deposit: deposit.trim(),
        advance: advance.trim(),
        method,
        ...readings,
      }),
    onSuccess: () => onSaved(room.id),
  });
  const money = (minor: bigint | null) =>
    minor === null ? "—" : formatLedgerMoney(minor, currency);

  const wanted = search.trim().toLowerCase();
  const listed = waiting.filter(
    (row) =>
      row.tenantId === tenantId ||
      [row.name, row.nameKm, row.phone].some((value) =>
        value.toLowerCase().includes(wanted),
      ),
  );
  const amount = (
    key: "rent" | "deposit" | "advance",
    label: string,
    value: string,
    wrong: boolean,
    hint?: string,
  ) => (
    <FormField
      label={`${label} (${currency})`}
      hint={hint}
      error={wrong && t("conInvalidNumber")}
    >
      {(field) => (
        <Input
          inputMode="decimal"
          autoComplete="off"
          className="tabular-nums"
          value={value}
          onChange={(event) =>
            setTyped({ ...typed, [key]: event.target.value })
          }
          {...field}
        />
      )}
    </FormField>
  );

  return (
    <form
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (valid && !save.isPending) save.mutate();
      }}
    >
      <FormField label={t("asnRoom")}>
        {(field) => (
          <Select
            className="w-full"
            value={room.id}
            onChange={(event) => {
              setRoomId(event.target.value);
              // Another room has its own price and meters.
              setTyped({});
              setReadings({ electricity: "", water: "" });
            }}
            {...field}
          >
            {rooms.map((row) => (
              <option key={row.id} value={row.id}>
                {row.unit} · {formatLedgerMoney(row.rentMinor, row.currency)}
              </option>
            ))}
          </Select>
        )}
      </FormField>
      {waiting.length > 5 && (
        <FormField label={t("asnFindTenant")}>
          {(field) => (
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              {...field}
            />
          )}
        </FormField>
      )}
      <FormField label={t("tenant")}>
        {(field) => (
          <Select
            className="w-full"
            value={tenantId}
            onChange={(event) => setTenantId(event.target.value)}
            {...field}
          >
            {listed.map((row) => (
              <option key={row.tenantId} value={row.tenantId}>
                {localName(row.name, row.nameKm, locale)}
              </option>
            ))}
            <option value="">{t("asnNewTenant")}</option>
          </Select>
        )}
      </FormField>
      {!tenantId && (
        <>
          <FormField label={t("asnName")}>
            {(field) => (
              <Input
                required
                maxLength={80}
                autoComplete="off"
                value={person.name}
                onChange={(event) =>
                  setPerson({ ...person, name: event.target.value })
                }
                {...field}
              />
            )}
          </FormField>
          <FormField label={t("asnNameKm")}>
            {(field) => (
              <Input
                maxLength={80}
                autoComplete="off"
                value={person.nameKm}
                onChange={(event) =>
                  setPerson({ ...person, nameKm: event.target.value })
                }
                {...field}
              />
            )}
          </FormField>
          <FormField
            label={t("asnPhone")}
            error={!!person.phone && phoneWrong && t("asnPhoneError")}
          >
            {(field) => (
              <Input
                required
                type="tel"
                autoComplete="off"
                value={person.phone}
                onChange={(event) =>
                  setPerson({ ...person, phone: event.target.value })
                }
                {...field}
              />
            )}
          </FormField>
        </>
      )}
      <FormField label={t("conMoveIn")} error={dateWrong && t("asnDateFuture")}>
        {(field) => (
          <DateSelect
            id={field.id}
            value={startDate}
            onChange={setStartDate}
            maxYear={Number(today.slice(0, 4))}
          />
        )}
      </FormField>
      <div className="grid grid-cols-2 gap-3">
        <FormField
          label={t("asnMonths")}
          error={length === null && t("asnMonthsError")}
        >
          {(field) => (
            <Input
              inputMode="numeric"
              value={months}
              onChange={(event) => setMonths(event.target.value)}
              {...field}
            />
          )}
        </FormField>
        <FormField
          label={t("asnPeople")}
          error={
            (count === null && t("conInvalidNumber")) ||
            (tooMany &&
              t("asnTooMany", { capacity: String(room.capacity ?? "") }))
          }
        >
          {(field) => (
            <Input
              inputMode="numeric"
              value={people}
              onChange={(event) => setPeople(event.target.value)}
              {...field}
            />
          )}
        </FormField>
      </div>
      {amount("rent", t("conRent"), rent, rentMinor === null)}
      {amount("deposit", t("conDeposit"), deposit, depositMinor === null)}
      {amount(
        "advance",
        t("conAdvance"),
        advance,
        advanceMinor === null,
        t("asnAdvanceHint"),
      )}
      <MethodField label={t("depMethod")} value={method} onChange={setMethod} />
      {(["electricity", "water"] as const).map((kind) => (
        <ReadingField
          key={kind}
          label={t("asnStart_" + kind)}
          value={readings[kind]}
          onChange={(value) => setReadings({ ...readings, [kind]: value })}
          last={room[kind]}
          date={startDate}
          required={required[kind]}
        />
      ))}
      <Summary
        rows={[
          [
            t("asnContractEnds"),
            length !== null && startDate
              ? formatDay(lastDayAfter(startDate, length), locale)
              : "—",
          ],
          [t("conDeposit"), money(depositMinor)],
          [t("asnFirstRent"), money(advanceMinor)],
        ]}
        total={[
          t("asnPayToday"),
          depositMinor === null || advanceMinor === null
            ? "—"
            : money(depositMinor + advanceMinor),
        ]}
      />
      <FormFooter
        error={save.error}
        disabled={!valid}
        pending={save.isPending}
        onCancel={onCancel}
      />
    </form>
  );
}
