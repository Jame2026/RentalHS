import type { NavIcon } from "@/frontend/lib/navigation";

export type Tone = "primary" | "success" | "warning" | "error";
const tones: Record<Tone, string> = {
  primary: "bg-tint-primary text-primary-text",
  success: "bg-tint-success text-success-text",
  warning: "bg-tint-warning text-warning-text",
  error: "bg-tint-error text-error-text",
};

export function FinancialSummaryCard({
  icon: Icon,
  tone,
  title,
  value,
  description,
}: {
  icon: NavIcon;
  tone: Tone;
  title: string;
  value: string;
  description: string;
}) {
  return (
    <article className="panel flex gap-3 p-4">
      <span
        className={`grid size-10 shrink-0 place-items-center rounded-lg ${tones[tone]}`}
      >
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <div className="min-w-0">
        <h3 className="caps text-xs font-semibold text-secondary-text khmer-safe">
          {title}
        </h3>
        <p className="mt-1 text-[22px] font-semibold leading-tight tabular-nums break-words">
          {value}
        </p>
        <p className="mt-1 text-xs text-secondary-text khmer-safe">
          {description}
        </p>
      </div>
    </article>
  );
}
