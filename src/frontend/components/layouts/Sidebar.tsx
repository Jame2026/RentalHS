import type { ReactNode } from "react";
export function Sidebar({ children }: { children: ReactNode }) {
  return (
    <aside className="hidden lg:block">
      <nav className="menu">{children}</nav>
    </aside>
  );
}
