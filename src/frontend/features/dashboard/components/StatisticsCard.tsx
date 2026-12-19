import Link from "next/link";
import type { NavIcon } from "@/frontend/lib/navigation";

export function StatisticsCard({
  icon: Icon,
  title,
  value,
  description,
  href,
}: {
  icon: NavIcon;
  title: string;
  value: number;
  description?: string;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="panel flex min-h-28 flex-col p-4 transition-colors duration-150 hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-primary"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="caps text-xs font-semibold text-secondary-text khmer-safe">
          {title}
        </span>
        <Icon aria-hidden="true" className="size-4 shrink-0 text-muted" />
      </span>
      <span className="mt-2 text-[26px] font-semibold leading-tight tabular-nums">
        {value}
      </span>
      {description && (
        <span className="mt-auto text-xs text-secondary-text khmer-safe">
          {description}
        </span>
      )}
    </Link>
  );
}
