import type { ReactNode } from "react";
export function MobileNavigation({ children }: { children: ReactNode }) {
  return <nav className="dock lg:hidden">{children}</nav>;
}
