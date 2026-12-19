"use client";
import { useContext } from "react";
import { useTranslations } from "next-intl";
import { ThemeContext } from "../../providers/ThemeProvider";
import { SunIcon, MoonIcon } from "../../lib/icons";
import { Button } from "../ui/Button";
export function ThemeSwitcher() {
  const { dark, toggle } = useContext(ThemeContext);
  const t = useTranslations();
  const Icon = dark ? SunIcon : MoonIcon;
  return (
    <Button
      className="btn-ghost btn-square btn-sm"
      aria-label={t("theme")}
      aria-pressed={dark}
      onClick={toggle}
    >
      <Icon aria-hidden="true" className="size-5" />
    </Button>
  );
}
