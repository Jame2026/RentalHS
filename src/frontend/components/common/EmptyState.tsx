import type { ReactNode } from "react";
export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <p className="p-6 text-center" role="status">
      {children}
    </p>
  );
}
