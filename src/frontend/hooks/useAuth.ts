"use client";
import { useContext } from "react";
import { SessionContext } from "../providers/SessionProvider";
export function useAuth() {
  return useContext(SessionContext);
}
