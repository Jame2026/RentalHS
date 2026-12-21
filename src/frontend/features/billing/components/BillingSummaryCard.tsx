import type { NavIcon } from "@/frontend/lib/navigation";

export type SummaryTone = "primary" | "info" | "success" | "warning" | "error";
const tones: Record<SummaryTone, string> = {
  primary: "bg-tint-primary text-primary-text",
  info: "bg-tint-info text-info-text",
  success: "bg-tint-success text-success-text",
  warning: "bg-tint-warning text-warning-text",
  error: "bg-tint-error text-error-text",
};

export function BillingSummaryCard({
  icon: Icon,
  tone,
  label,
  values,
  loading,
}: {
  icon: NavIcon;
  tone: SummaryTone;
  label: string;
  // The first value is shown large; any other currency follows below.
  values: string[];
  loading?: boolean;
}) {
  const [main, ...rest] = values;
  return (
    <article className="panel flex items-center gap-3 p-5">
      <span
        className={`grid size-10 shrink-0 place-items-center rounded-lg ${tones[tone]}`}
      >
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0">
        <h2 className="caps text-xs font-semibold text-secondary-text khmer-safe">
          {label}
        </h2>
        {loading ? (
          <span className="skeleton mt-1 block h-6 w-24" />
        ) : (
          <p className="mt-0.5 text-[22px] font-semibold leading-tight tabular-nums break-words">
            {main}
            {rest.map((value) => (
              <span
                key={value}
                className="block text-sm font-medium text-secondary-text"
              >
                + {value}
              </span>
            ))}
          </p>
        )}
      </div>
    </article>
  );
}
