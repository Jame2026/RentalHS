"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import type {
  AccountProfile,
  NotificationItem,
} from "@/shared/types/dashboard.types";
import { formatDayMonthYear } from "@/shared/utils/date";
import { LanguageSwitcher } from "../common/LanguageSwitcher";
import { ThemeSwitcher } from "../common/ThemeSwitcher";
import { Dropdown, dropdownItem } from "../ui/Dropdown";
import { EmptyState } from "../ui/EmptyState";
import {
  Bars3Icon,
  BellIcon,
  ChevronDoubleLeftIcon,
  ChevronDoubleRightIcon,
  ChevronDownIcon,
  Cog6ToothIcon,
  LockClosedIcon,
  MagnifyingGlassIcon,
  UserCircleIcon,
} from "../../lib/icons";

type Props = {
  profile: AccountProfile;
  notifications: NotificationItem[];
  collapsed: boolean;
  onToggleSidebar: () => void;
  onOpenDrawer: () => void;
  actions?: ReactNode;
  logout?: ReactNode;
};

const noticeKeys = {
  overdue: "noticeOverdue",
  payment: "noticePayment",
  contract: "noticeContract",
  inquiry: "noticeInquiry",
} as const;

function initials(text: string) {
  const words = text
    .trim()
    .split(/[\s@.]+/)
    .filter(Boolean);
  return (words[0]?.[0] ?? "") + (words[1]?.[0] ?? "");
}

function SearchForm({ className = "" }: { className?: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = String(new FormData(event.currentTarget).get("q") ?? "");
    const search = query.trim() ? "?q=" + encodeURIComponent(query.trim()) : "";
    router.push(`/${locale}/tenants${search}`);
  }
  return (
    <form role="search" className={className} onSubmit={submit}>
      <label className="input h-10 w-full border-base-300 bg-base-100">
        <MagnifyingGlassIcon aria-hidden="true" className="size-4 text-muted" />
        <span className="sr-only">{t("searchLabel")}</span>
        <input
          type="search"
          name="q"
          maxLength={80}
          placeholder={t("searchTenants")}
          className="grow"
        />
      </label>
    </form>
  );
}

function Notifications({ items }: { items: NotificationItem[] }) {
  const t = useTranslations();
  const locale = useLocale();
  const unread = items.filter((item) => item.unread).length;
  return (
    <Dropdown
      label={t("notifications")}
      triggerClassName="btn btn-ghost btn-square btn-sm relative"
      panelClassName="w-80 max-w-[calc(100vw-2rem)]"
      trigger={
        <>
          <BellIcon aria-hidden="true" className="size-5" />
          {unread > 0 && (
            <span className="badge badge-xs badge-error absolute -right-0.5 -top-0.5 px-1">
              {unread}
              <span className="sr-only">{t("unread", { count: unread })}</span>
            </span>
          )}
        </>
      }
    >
      <p className="px-3 py-2 text-sm font-semibold">{t("notifications")}</p>
      {items.length ? (
        <ul className="grid">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-start gap-2 rounded-lg px-3 py-2 text-sm"
            >
              <span
                aria-hidden="true"
                className={`mt-1.5 size-2 shrink-0 rounded-full ${
                  item.unread ? "bg-primary" : "bg-base-300"
                }`}
              />
              <span className="grid">
                {item.kind === "inquiry" ? (
                  <Link className="link" href={`/${locale}/inquiries`}>
                    {t(noticeKeys[item.kind], { unit: item.unit })}
                  </Link>
                ) : (
                  <span>{t(noticeKeys[item.kind], { unit: item.unit })}</span>
                )}
                <span className="text-xs text-secondary-text">
                  {formatDayMonthYear(item.time)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState>{t("noNotifications")}</EmptyState>
      )}
    </Dropdown>
  );
}

function ProfileMenu({
  profile,
  logout,
}: {
  profile: AccountProfile;
  logout?: ReactNode;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const name = profile.demo ? t("guest") : profile.name || profile.email;
  return (
    <Dropdown
      label={t("accountMenu")}
      triggerClassName="btn btn-ghost h-11 gap-2 px-1.5 sm:px-2"
      trigger={
        <>
          <span className="grid size-8 place-items-center rounded-full bg-tint-primary text-xs font-semibold uppercase text-primary-text">
            {initials(name) || "?"}
          </span>
          <span className="hidden text-left leading-tight xl:grid">
            <span className="max-w-36 truncate text-sm font-semibold">
              {name}
            </span>
            <span className="text-xs font-normal text-secondary-text">
              {t(profile.roleKey)}
            </span>
          </span>
          <ChevronDownIcon
            aria-hidden="true"
            className="hidden size-4 xl:block"
          />
        </>
      }
    >
      {(close) => (
        <>
          <Link
            className={dropdownItem}
            href={`/${locale}/settings`}
            onClick={close}
          >
            <UserCircleIcon aria-hidden="true" className="size-4" />
            {t("myProfile")}
          </Link>
          <Link
            className={dropdownItem}
            href={`/${locale}/settings`}
            onClick={close}
          >
            <Cog6ToothIcon aria-hidden="true" className="size-4" />
            {t("accountSettings")}
          </Link>
          <Link
            className={dropdownItem}
            href={`/${locale}/forgot-password`}
            onClick={close}
          >
            <LockClosedIcon aria-hidden="true" className="size-4" />
            {t("changePassword")}
          </Link>
          {logout && (
            <div className="mt-1 border-t border-base-300 pt-1">{logout}</div>
          )}
        </>
      )}
    </Dropdown>
  );
}

export function TopNavbar({
  profile,
  notifications,
  collapsed,
  onToggleSidebar,
  onOpenDrawer,
  actions,
  logout,
}: Props) {
  const t = useTranslations();
  const [searching, setSearching] = useState(false);
  const Toggle = collapsed ? ChevronDoubleRightIcon : ChevronDoubleLeftIcon;
  return (
    <header className="sticky top-0 z-30 border-b border-base-300 bg-base-100">
      <div className="flex h-16 items-center gap-2 px-3 sm:px-6">
        <button
          type="button"
          className="btn btn-ghost btn-square btn-sm lg:hidden"
          aria-label={t("openMenu")}
          onClick={onOpenDrawer}
        >
          <Bars3Icon aria-hidden="true" className="size-5" />
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-square btn-sm hidden lg:inline-flex"
          aria-label={t(collapsed ? "expandSidebar" : "collapseSidebar")}
          aria-expanded={!collapsed}
          onClick={onToggleSidebar}
        >
          <Toggle aria-hidden="true" className="size-5" />
        </button>
        <SearchForm className="hidden w-[360px] max-w-full md:block" />
        <button
          type="button"
          className="btn btn-ghost btn-square btn-sm md:hidden"
          aria-label={t("searchLabel")}
          aria-expanded={searching}
          onClick={() => setSearching(!searching)}
        >
          <MagnifyingGlassIcon aria-hidden="true" className="size-5" />
        </button>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {actions}
          <LanguageSwitcher />
          <ThemeSwitcher />
          <Notifications items={notifications} />
          <ProfileMenu profile={profile} logout={logout} />
        </div>
      </div>
      {searching && <SearchForm className="px-3 pb-3 md:hidden" />}
    </header>
  );
}
