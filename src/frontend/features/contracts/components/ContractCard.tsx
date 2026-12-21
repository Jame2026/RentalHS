import { useId, type ReactNode } from "react";

export function ContractCard({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="panel min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
        <div className="min-w-0">
          <h2 id={id} className="text-base font-semibold khmer-safe">
            {title}
          </h2>
          {subtitle && (
            <p className="text-sm text-secondary-text khmer-safe">{subtitle}</p>
          )}
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        )}
      </div>
      {children}
    </section>
  );
}

export type Fact = [label: string, value: ReactNode];

// Muted label on the left, bold value on the right, a light line between rows.
export function Facts({ rows }: { rows: Fact[] }) {
  return (
    <dl className="divide-y divide-base-300 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4 py-2">
          <dt className="shrink-0 text-secondary-text khmer-safe">{label}</dt>
          <dd className="min-w-0 break-words text-right font-semibold tabular-nums khmer-safe">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
