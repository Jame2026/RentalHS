import type { ReactNode } from "react";
import type { NavIcon } from "@/frontend/lib/navigation";

export function LedgerSummaryCard({
  icon: Icon,
  iconClass,
  label,
  value,
  note,
  loading,
}: {
  icon: NavIcon;
  iconClass: string;
  label: string;
  value: string;
  note?: ReactNode;
  loading?: boolean;
}) {
  return (
    <article className="panel flex items-start gap-3 p-5">
      <span
        className={`grid size-10 shrink-0 place-items-center rounded-lg ${iconClass}`}
      >
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0">
        <h2 className="caps text-xs font-semibold text-secondary-text khmer-safe">
          {label}
        </h2>
        {loading ? (
          <span className="skeleton mt-1 block h-6 w-28" />
        ) : (
          <>
            <p className="mt-0.5 text-[22px] font-semibold leading-tight tabular-nums break-words">
              {value}
            </p>
            {note && <div className="mt-0.5 khmer-safe">{note}</div>}
          </>
        )}
      </div>
    </article>
  );
}
