"use client";
import { useState, type ReactNode } from "react";
import type {
  AccountProfile,
  NotificationItem,
} from "@/shared/types/dashboard.types";
import { Sidebar } from "./Sidebar";
import { MobileDrawer } from "./MobileDrawer";
import { TopNavbar } from "./TopNavbar";
import { SkipLink } from "./SkipLink";

type Props = {
  children: ReactNode;
  profile: AccountProfile;
  notifications: NotificationItem[];
  initialCollapsed: boolean;
  actions?: ReactNode;
  logout?: ReactNode;
};

// Fixed sidebar from 1024 px, a drawer below. The choice to collapse the
// sidebar is kept in a cookie so the server renders the same width.
export function DashboardLayout({
  children,
  profile,
  notifications,
  initialCollapsed,
  actions,
  logout,
}: Props) {
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawer, setDrawer] = useState(false);
  function toggle() {
    const next = !collapsed;
    document.cookie =
      "sidebar=" +
      (next ? "collapsed" : "expanded") +
      "; Path=/; Max-Age=31536000; SameSite=Lax";
    setCollapsed(next);
  }
  return (
    <div className="min-h-screen bg-base-200">
      <SkipLink />
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden transition-[width] duration-200 lg:block ${
          collapsed ? "w-[72px]" : "w-60"
        }`}
      >
        <Sidebar collapsed={collapsed} />
      </aside>
      <MobileDrawer open={drawer} onClose={() => setDrawer(false)} />
      <div
        className={`min-w-0 transition-[padding] duration-200 ${
          collapsed ? "lg:pl-[72px]" : "lg:pl-60"
        }`}
      >
        <TopNavbar
          profile={profile}
          notifications={notifications}
          collapsed={collapsed}
          onToggleSidebar={toggle}
          onOpenDrawer={() => setDrawer(true)}
          actions={actions}
          logout={logout}
        />
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1600px] scroll-mt-28 p-4 outline-none sm:p-6"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
