import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { getViewer } from "@/frontend/lib/server-api";
import { DashboardLayout } from "@/frontend/components/layouts/DashboardLayout";
import { SignOutButton } from "@/frontend/features/auth/SignOutButton";
import { RecordPaymentButton } from "@/frontend/features/payments/components/RecordPaymentButton";
import { SessionProvider } from "@/frontend/providers/SessionProvider";
import { QueryProvider } from "@/frontend/providers/QueryProvider";
import { dropdownItem } from "@/frontend/components/ui/Dropdown";

export default async function OwnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const { session, demo, profile, notifications } = await getViewer();
  if (!profile) redirect(`/${locale}/login`);
  if (!profile.workspace) redirect(`/${locale}/portal/dashboard`);
  const collapsed = (await cookies()).get("sidebar")?.value === "collapsed";
  return (
    <SessionProvider demo={demo} session={session}>
      <QueryProvider>
        <DashboardLayout
          profile={profile}
          notifications={notifications}
          initialCollapsed={collapsed}
          actions={<RecordPaymentButton />}
          logout={
            session && (
              <SignOutButton className={dropdownItem + " text-error-text"} />
            )
          }
        >
          {children}
        </DashboardLayout>
      </QueryProvider>
    </SessionProvider>
  );
}
