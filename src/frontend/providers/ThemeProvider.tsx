"use client";
import { createContext, useState, type ReactNode } from "react";
export const ThemeContext = createContext({ dark: false, toggle: () => {} });
export function ThemeProvider({
  children,
  initialDark,
}: {
  children: ReactNode;
  initialDark: boolean;
}) {
  const [dark, setDark] = useState(initialDark);
  function toggle() {
    const theme = dark ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    document.cookie =
      "theme=" + theme + "; Path=/; Max-Age=31536000; SameSite=Lax";
    setDark(!dark);
  }
  return (
    <ThemeContext.Provider value={{ dark, toggle }}>
      {children}
    </ThemeContext.Provider>
  );
}
