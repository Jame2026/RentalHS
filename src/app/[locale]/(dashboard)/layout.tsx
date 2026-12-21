import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { getAccountSession } from "@/backend/auth/session";
import { application } from "@/backend/config/application";
import {
  demoProfile,
  getAccountProfile,
  getNotifications,
} from "@/backend/modules/users/profile.service";
import { DashboardLayout } from "@/frontend/components/layouts/DashboardLayout";
import { AuthButton } from "@/frontend/features/auth/AuthButton";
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
  const session = await getAccountSession();
  const { demo } = application;
  const userId = session?.user?.id;
  if (!demo && !userId) redirect(`/${locale}/login`);
  const profile = userId ? await getAccountProfile(userId) : demoProfile;
  const collapsed = (await cookies()).get("sidebar")?.value === "collapsed";
  return (
    <SessionProvider demo={demo} session={session}>
      <QueryProvider>
        <DashboardLayout
          profile={profile}
          notifications={getNotifications(demo)}
          initialCollapsed={collapsed}
          actions={<RecordPaymentButton />}
          logout={
            session && (
              <AuthButton
                signedIn
                className={dropdownItem + " text-error-text"}
              />
            )
          }
        >
          {children}
        </DashboardLayout>
      </QueryProvider>
    </SessionProvider>
  );
}
