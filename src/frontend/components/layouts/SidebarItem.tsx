"use client";
import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/frontend/hooks/useAuth";
import { isActive, type NavItem } from "../../lib/navigation";

function NavigationIcon({ icon: Icon }: Pick<NavItem, "icon">) {
  const { pending } = useLinkStatus();
  return pending ? (
    <span
      aria-hidden="true"
      className="loading loading-spinner size-[18px] shrink-0"
    />
  ) : (
    <Icon aria-hidden="true" className="size-[18px] shrink-0" />
  );
}

export function SidebarItem({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const active = isActive(usePathname(), locale, item.href);
  const { canViewActivityLogs } = useAuth();
  if (item.href === "/activity-logs" && !canViewActivityLogs) return null;
  const label = t(item.label);
  return (
    <li>
      <Link
        href={`/${locale}${item.href}`}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        title={collapsed ? label : undefined}
        className={`flex h-9 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-150 outline-none focus-visible:ring-2 focus-visible:ring-primary ${
          collapsed ? "justify-center" : ""
        } ${
          active
            ? "bg-sidebar-active font-semibold text-white"
            : "text-sidebar-text hover:bg-sidebar-hover hover:text-white"
        }`}
      >
        <NavigationIcon icon={item.icon} />
        <span className={collapsed ? "sr-only" : "truncate khmer-safe"}>
          {label}
        </span>
      </Link>
    </li>
  );
}
