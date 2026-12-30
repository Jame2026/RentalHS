"use client";

import { useState } from "react";
import { Select } from "./Select";

function daysInMonth(year: number, month: number) {
  if (!month) return 31;
  return new Date(year || 2000, month, 0).getDate();
}

function parseIsoDate(value: string): [string, string, string] {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? "");
  if (!match) return ["", "", ""];
  return [match[3], match[2], match[1]];
}

const pad2 = (n: number) => String(n).padStart(2, "0");

export function DateSelect({
  value,
  defaultValue = "",
  onChange,
  name,
  disabled = false,
  minYear = 1990,
  maxYear = new Date().getFullYear() + 5,
  yearOrder = "desc",
  className = "",
  dayLabel = "DD",
  monthLabel = "MM",
  yearLabel = "YYYY",
  id,
}: {
  value?: string;
  defaultValue?: string;
  onChange?: (isoDate: string) => void;
  name?: string;
  disabled?: boolean;
  minYear?: number;
  maxYear?: number;
  yearOrder?: "asc" | "desc";
  className?: string;
  dayLabel?: string;
  monthLabel?: string;
  yearLabel?: string;
  id?: string;
}) {
  const controlled = value !== undefined;
  const [internal, setInternal] = useState(defaultValue);
  const current = controlled ? value : internal;
  const [day, month, year] = parseIsoDate(current);
  const [draft, setDraft] = useState<[string, string, string] | null>(null);
  const activeDay = draft ? draft[0] : day;
  const activeMonth = draft ? draft[1] : month;
  const activeYear = draft ? draft[2] : year;
  const maxDay = daysInMonth(Number(activeYear), Number(activeMonth));

  const years: number[] = [];
  if (yearOrder === "desc") {
    for (let y = maxYear; y >= minYear; y -= 1) years.push(y);
  } else {
    for (let y = minYear; y <= maxYear; y += 1) years.push(y);
  }

  function emit(iso: string) {
    if (!controlled) setInternal(iso);
    onChange?.(iso);
  }

  function commit(nextDay: string, nextMonth: string, nextYear: string) {
    if (!nextDay && !nextMonth && !nextYear) {
      setDraft(null);
      emit("");
      return;
    }
    const clampedDay =
      nextDay &&
      Number(nextDay) > daysInMonth(Number(nextYear), Number(nextMonth))
        ? pad2(daysInMonth(Number(nextYear), Number(nextMonth)))
        : nextDay;
    if (clampedDay && nextMonth && nextYear) {
      setDraft(null);
      emit(`${nextYear}-${nextMonth}-${clampedDay}`);
    } else {
      setDraft([clampedDay, nextMonth, nextYear]);
      emit("");
    }
  }

  return (
    <div
      id={id}
      className={`grid grid-cols-3 gap-2 ${className}`}
      role="group"
    >
      {name && <input type="hidden" name={name} value={current} />}
      <Select
        aria-label={dayLabel}
        value={activeDay}
        disabled={disabled}
        className="w-full min-w-0 tabular-nums"
        onChange={(e) => commit(e.target.value, activeMonth, activeYear)}
      >
        <option value="">{dayLabel}</option>
        {Array.from({ length: maxDay }, (_, i) => pad2(i + 1)).map((d) => (
          <option key={d} value={d}>
            {d}
          </option>
        ))}
      </Select>
      <Select
        aria-label={monthLabel}
        value={activeMonth}
        disabled={disabled}
        className="w-full min-w-0 tabular-nums"
        onChange={(e) => commit(activeDay, e.target.value, activeYear)}
      >
        <option value="">{monthLabel}</option>
        {Array.from({ length: 12 }, (_, i) => pad2(i + 1)).map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </Select>
      <Select
        aria-label={yearLabel}
        value={activeYear}
        disabled={disabled}
        className="w-full min-w-0 tabular-nums"
        onChange={(e) => commit(activeDay, activeMonth, e.target.value)}
      >
        <option value="">{yearLabel}</option>
        {years.map((y) => (
          <option key={y} value={String(y)}>
            {y}
          </option>
        ))}
      </Select>
    </div>
  );
}
