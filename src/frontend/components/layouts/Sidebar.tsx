"use client";
import { BrandMark } from "@/frontend/components/ui/BrandMark";
import { systemName } from "@/shared/constants/brand";
import { useTranslations } from "next-intl";
import { navigation } from "../../lib/navigation";
import { SidebarGroup } from "./SidebarGroup";

export function Sidebar({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations();
  return (
    <div className="flex h-full flex-col bg-sidebar">
      <div
        className={`flex h-16 shrink-0 items-center gap-3 border-b border-sidebar-hover ${
          collapsed ? "justify-center px-2" : "px-4"
        }`}
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary text-white">
          <BrandMark className="w-6" />
        </span>
        <span className={collapsed ? "sr-only" : "min-w-0"}>
          <span className="block text-sm font-semibold text-white">
            {systemName}
          </span>
          <span className="block truncate text-xs text-sidebar-text">
            {t("appSubtitle")}
          </span>
        </span>
      </div>
      <nav
        aria-label={t("mainNavigation")}
        className="flex-1 overflow-y-auto px-3 pb-6"
      >
        {navigation.map((group) => (
          <SidebarGroup
            key={group.label}
            group={group}
            collapsed={collapsed}
            onNavigate={onNavigate}
          />
        ))}
      </nav>
    </div>
  );
}
