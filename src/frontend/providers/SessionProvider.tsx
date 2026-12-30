"use client";
import { createContext, type ReactNode } from "react";
import type { Session } from "next-auth";
type SessionState = {
  canViewActivityLogs: boolean;
  demo: boolean;
  session: Session | null;
};
export const SessionContext = createContext<SessionState>({
  demo: false, session: null, canViewActivityLogs: false,
});
export function SessionProvider({
  children,
  ...value
}: SessionState & {
  children: ReactNode;
}) {
  return (
    <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
  );
}
