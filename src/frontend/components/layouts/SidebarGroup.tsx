"use client";
import { useId } from "react";
import { useTranslations } from "next-intl";
import type { NavGroup } from "../../lib/navigation";
import { SidebarItem } from "./SidebarItem";

export function SidebarGroup({
  group,
  collapsed,
  onNavigate,
}: {
  group: NavGroup;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations();
  const id = useId();
  return (
    <div className={`grid gap-0.5 ${group.quiet ? "pt-3" : ""}`}>
      <p
        id={id}
        className={
          collapsed || group.quiet
            ? "sr-only"
            : "caps px-3 pt-4 pb-1 text-[11px] font-semibold text-sidebar-label"
        }
      >
        {t(group.label)}
      </p>
      {collapsed && !group.quiet && (
        <hr className="mx-3 my-2 border-sidebar-hover" />
      )}
      <ul className="grid gap-0.5" aria-labelledby={id}>
        {group.items.map((item) => (
          <SidebarItem
            key={item.href}
            item={item}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        ))}
      </ul>
    </div>
  );
}
