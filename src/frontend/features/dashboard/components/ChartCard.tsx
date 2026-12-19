import type { ReactNode } from "react";

export function ChartCard({
  title,
  aside,
  children,
  className = "",
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`panel min-w-0 p-5 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold khmer-safe">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export type Range = 6 | 12;

export function RangeSelect({
  value,
  onChange,
  label,
  options,
}: {
  value: Range;
  onChange: (value: Range) => void;
  label: string;
  options: { value: Range; label: string }[];
}) {
  return (
    <select
      aria-label={label}
      className="select select-sm w-auto border-base-300 text-xs"
      value={value}
      onChange={(event) => onChange(Number(event.target.value) as Range)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
