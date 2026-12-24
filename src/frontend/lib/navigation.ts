import type { ComponentType, SVGProps } from "react";
import {
  ArchiveBoxIcon,
  BanknotesIcon,
  BellIcon,
  BoltIcon,
  BuildingOutlineIcon,
  BuildingStorefrontIcon,
  CalculatorIcon,
  ChartBarIcon,
  ClipboardDocumentListIcon,
  Cog6ToothIcon,
  DocumentDuplicateIcon,
  DocumentTextIcon,
  HomeIcon,
  KeyIcon,
  ShieldCheckIcon,
  UserGroupIcon,
  UsersIcon,
  WalletIcon,
} from "./icons";

export type NavIcon = ComponentType<SVGProps<SVGSVGElement>>;
export type NavItem = { label: string; href: string; icon: NavIcon };
// A quiet label is only read aloud, for a group of one obvious item.
export type NavGroup = { label: string; quiet?: boolean; items: NavItem[] };

// Labels are translation keys. Hrefs omit the locale prefix.
export const navigation: NavGroup[] = [
  {
    label: "navMain",
    quiet: true,
    items: [{ label: "dashboard", href: "/dashboard", icon: HomeIcon }],
  },
  {
    label: "navProperty",
    items: [
      { label: "properties", href: "/properties", icon: BuildingOutlineIcon },
      { label: "rooms", href: "/rooms", icon: BuildingStorefrontIcon },
      { label: "inventory", href: "/inventory", icon: ArchiveBoxIcon },
    ],
  },
  {
    label: "navTenancy",
    items: [
      { label: "tenants", href: "/tenants", icon: UsersIcon },
      { label: "roomAssignments", href: "/room-assignments", icon: KeyIcon },
      { label: "rentalContracts", href: "/contracts", icon: DocumentTextIcon },
    ],
  },
  {
    label: "navFinance",
    items: [
      { label: "meterReadings", href: "/meter-readings", icon: BoltIcon },
      { label: "generateBilling", href: "/billing", icon: CalculatorIcon },
      { label: "invoices", href: "/invoices", icon: DocumentDuplicateIcon },
      { label: "payments", href: "/payments", icon: BanknotesIcon },
      { label: "securityDeposits", href: "/deposits", icon: ShieldCheckIcon },
      { label: "expenses", href: "/expenses", icon: WalletIcon },
    ],
  },
  {
    label: "navInsights",
    items: [
      { label: "reports", href: "/reports", icon: ChartBarIcon },
      { label: "notificationLogs", href: "/notifications", icon: BellIcon },
    ],
  },
  {
    label: "navAdministration",
    items: [
      { label: "users", href: "/users", icon: UserGroupIcon },
      {
        label: "activityLogs",
        href: "/activity-logs",
        icon: ClipboardDocumentListIcon,
      },
      { label: "settings", href: "/settings", icon: Cog6ToothIcon },
    ],
  },
];

// Sections listed in the navigation that have no page of their own yet.
export const plannedSections: Record<string, string> = {
  maintenance: "maintenance",
  payments: "payments",
  reports: "reports",
  utilities: "utilities",
  "room-assignments": "roomAssignments",
  notifications: "notificationLogs",
  "activity-logs": "activityLogs",
};

// The deepest navigation entry that contains the open page.
export function currentItem(pathname: string, locale: string) {
  return navigation
    .flatMap((group) => group.items)
    .find((item) => isActive(pathname, locale, item.href));
}

export function isActive(pathname: string, locale: string, href: string) {
  const target = "/" + locale + href;
  return pathname === target || pathname.startsWith(target + "/");
}
