"use client";
import { createContext, type ReactNode } from "react";
import type { Session } from "next-auth";
export const SessionContext = createContext<{
  demo: boolean;
  session: Session | null;
}>({ demo: false, session: null });
export function SessionProvider({
  children,
  ...value
}: {
  demo: boolean;
  session: Session | null;
  children: ReactNode;
}) {
  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}
