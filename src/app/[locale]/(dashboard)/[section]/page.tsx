import ActivityLogs from "../activity-logs/screen";
import Dashboard from "../dashboard/screen";
import Rooms from "../rooms/screen";
import Tenants from "../tenants/screen";
import Invoices from "../invoices/screen";
import Payments from "../payments/screen";
import Properties from "../properties/screen";
import Settings from "../settings/screen";
import Contracts from "../contracts/screen";
import Deposits from "../deposits/screen";
import Expenses from "../expenses/screen";
import Billing from "../billing/screen";
import MeterReadings from "../meter-readings/screen";
import Inventory from "../inventory/screen";
import Reports from "../reports/screen";
import RoomAssignments from "../room-assignments/screen";
import Users from "../users/screen";
import Notifications from "../notifications/screen";
import Inquiries from "../inquiries/screen";
import { notFound } from "next/navigation";
import { SectionPlaceholder } from "@/frontend/components/common/SectionPlaceholder";
import { plannedSections } from "@/frontend/lib/navigation";

// One compiled route for sidebar sections. Nested record URLs keep their own pages.
export default async function Page({
  params,
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  switch (section) {
    case "dashboard":
      return <Dashboard />;
    case "rooms":
      return <Rooms searchParams={searchParams} />;
    case "tenants":
      return <Tenants searchParams={searchParams} />;
    case "invoices":
      return <Invoices searchParams={searchParams} />;
    case "payments":
      return <Payments searchParams={searchParams} />;
    case "meter-readings":
      return <MeterReadings searchParams={searchParams} />;
    case "properties":
      return <Properties searchParams={searchParams} />;
    case "settings":
      return <Settings />;
    case "contracts":
      return <Contracts searchParams={searchParams} />;
    case "deposits":
      return <Deposits searchParams={searchParams} />;
    case "expenses":
      return <Expenses searchParams={searchParams} />;
    case "billing":
      return <Billing searchParams={searchParams} />;
    case "inventory":
      return <Inventory searchParams={searchParams} />;
    case "room-assignments":
      return <RoomAssignments searchParams={searchParams} />;
    case "reports":
      return <Reports />;
    case "activity-logs":
      return <ActivityLogs searchParams={searchParams} />;
    case "users":
      return <Users searchParams={searchParams} />;
    case "inquiries":
      return <Inquiries />;
    case "notifications":
      return <Notifications searchParams={searchParams} />;
  }
  if (!Object.hasOwn(plannedSections, section)) notFound();
  return <SectionPlaceholder section={plannedSections[section]} />;
}
