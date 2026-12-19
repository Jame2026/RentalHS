import type { ReactNode } from "react";
import { InboxIcon } from "../../lib/icons";

export function EmptyState({
  children,
  icon = true,
}: {
  children: ReactNode;
  icon?: boolean;
}) {
  return (
    <div
      className="grid place-items-center gap-2 p-6 text-center text-secondary-text"
      role="status"
    >
      {icon && <InboxIcon aria-hidden="true" className="size-6 text-muted" />}
      <p>{children}</p>
    </div>
  );
}
