import type {
  ActivityRow,
  FinanceOverview,
  PaymentRow,
} from "@/shared/types/dashboard.types";
import { billingMonth, localDate, recentMonths } from "@/shared/utils/date";
import { fromMinor } from "../billing/billing.calculator";
import { decimalToUsdCents } from "../payments/payment.calculator";
import type { DashboardSources } from "./dashboard.repository";

// Allocations are normalized USD amounts (computeInvoiceOwedUsdCents), not
// invoice-currency amounts. This report deliberately excludes KHR invoices.
const currency = "USD";
const dayMs = 86_400_000;
const dayOf = (date: Date) => date.toISOString().slice(0, 10);
const asDate = (day: string) => new Date(day + "T00:00:00Z");

// Aggregate in integer minor units; only the existing UI contract uses major
// unit numbers. Refuse unsafe totals instead of silently losing precision.
function display(minor: bigint) {
  if (
    minor > BigInt(Number.MAX_SAFE_INTEGER) ||
    minor < BigInt(Number.MIN_SAFE_INTEGER)
  )
    throw new RangeError("Dashboard amount exceeds safe display range");
  return Number(fromMinor(minor, currency));
}

function occupancyAt(sources: DashboardSources, month: string, now: Date) {
  const current = month === billingMonth(now);
  const [year, monthNumber] = month.split("-").map(Number);
  const lastDay = current
    ? localDate(now)
    : dayOf(new Date(Date.UTC(year, monthNumber, 0)));
  const cutoff = current ? now : new Date(lastDay + "T23:59:59.999+07:00");
  const rooms = sources.rooms.filter(
    (room) =>
      room.createdAt <= cutoff &&
      (!room.archivedAt || room.archivedAt > cutoff),
  );
  const occupied = rooms.filter((room) =>
    room.contracts.some(
      (contract) =>
        dayOf(contract.startDate) <= lastDay &&
        // Scheduled expiry does not close an active stay (shared/utils/room.ts).
        (contract.status === "active" ||
          !contract.endDate ||
          // Rollover stores the last occupied day, not a departure date.
          (contract.status === "expired"
            ? dayOf(contract.endDate) >= lastDay
            : dayOf(contract.endDate) > lastDay)) &&
        (!contract.movedOutOn || dayOf(contract.movedOutOn) > lastDay),
    ),
  ).length;
  return rooms.length ? (100 * occupied) / rooms.length : 0;
}

function sourceActivities(sources: DashboardSources): ActivityRow[] {
  return [
    ...sources.recentContracts.map((row): ActivityRow => ({
      id: "contract:" + row.id,
      kind: "contract",
      unit: row.room.unit,
      user: row.createdBy?.name ?? "",
      time: row.createdAt.toISOString(),
    })),
    ...sources.readings.map((row): ActivityRow => ({
      id: "reading:" + row.id,
      kind: "reading",
      unit: row.meter.room.unit,
      user: "",
      time: row.createdAt.toISOString(),
    })),
    ...sources.maintenance.map((row): ActivityRow => ({
      id: "maintenance:" + row.id,
      kind: "maintenance",
      unit: row.room.unit,
      user: row.requestedBy?.name ?? "",
      time: row.createdAt.toISOString(),
    })),
  ];
}

export function aggregateDashboard(
  sources: DashboardSources,
  now: Date,
): FinanceOverview {
  const today = localDate(now);
  const currentMonth = billingMonth(now);
  const buckets = recentMonths(12, now).map((month) => ({
    month,
    collected: 0n,
    billed: 0n,
    outstanding: 0n,
  }));
  const byMonth = new Map(buckets.map((bucket) => [bucket.month, bucket]));
  let expected = 0n,
    collected = 0n,
    outstanding = 0n,
    overdue = 0n,
    overdueCount = 0;
  const invoices: FinanceOverview["invoices"] = [];
  const activities = sourceActivities(sources);
  for (const invoice of sources.invoices) {
    if (invoice.currency !== currency)
      throw new Error("Dashboard reporting supports USD invoices only");
    const paid = invoice.allocations.reduce(
      (sum, part) => sum + decimalToUsdCents(part.amount),
      0n,
    );
    const due = invoice.totalMinor > paid ? invoice.totalMinor - paid : 0n;
    const month = dayOf(invoice.issueDate).slice(0, 7);
    const bucket = byMonth.get(month);
    if (bucket) {
      bucket.billed += invoice.totalMinor;
      bucket.outstanding += due;
    }
    if (month === currentMonth) expected += invoice.totalMinor;
    outstanding += due;
    const isOverdue = dayOf(invoice.dueDate) < today && due > 0n;
    if (isOverdue) {
      overdue += due;
      overdueCount++;
    }
    if (due > 0n) {
      const saved =
        invoice.snapshot &&
        typeof invoice.snapshot === "object" &&
        !Array.isArray(invoice.snapshot)
          ? invoice.snapshot
          : {};
      invoices.push({
        id: invoice.id,
        number: invoice.number,
        tenant:
          typeof saved.tenant === "string"
            ? saved.tenant
            : (invoice.contract.tenants[0]?.tenant.name ?? ""),
        unit:
          typeof saved.room === "string"
            ? saved.room
            : invoice.contract.room.unit,
        amount: display(due),
        currency,
        dueDate: dayOf(invoice.dueDate),
        daysOverdue: Math.max(
          0,
          Math.round(
            (asDate(today).getTime() - invoice.dueDate.getTime()) / dayMs,
          ),
        ),
        status: isOverdue ? "overdue" : paid > 0n ? "partial" : "unpaid",
      });
    }
    activities.push({
      id: "invoice:" + invoice.id,
      kind: "invoice",
      unit: invoice.contract.room.unit,
      user: "",
      time: invoice.createdAt.toISOString(),
    });
  }
  // A receipt can have several allocations; count/show its scoped amount once.
  const payments = new Map<
    string,
    { row: PaymentRow; minor: bigint; units: Set<string>; user: string }
  >();
  for (const allocation of sources.allocations) {
    const { payment, invoice } = allocation;
    const date = payment.paidAt ?? payment.createdAt;
    if (payment.currency !== currency)
      throw new Error("Dashboard reporting supports USD payments only");
    const minor = decimalToUsdCents(allocation.amount);
    const bucket = byMonth.get(billingMonth(date));
    if (bucket) bucket.collected += minor;
    if (billingMonth(date) === currentMonth) collected += minor;
    const existing = payments.get(payment.id);
    if (existing) {
      existing.minor += minor;
      if (invoice) existing.units.add(invoice.contract.room.unit);
      continue;
    }
    payments.set(payment.id, {
      minor,
      units: new Set(invoice ? [invoice.contract.room.unit] : []),
      user: payment.recordedBy?.name ?? "",
      row: {
        id: payment.id,
        tenant: payment.tenant.name,
        unit: "",
        amount: 0,
        currency,
        date: date.toISOString(),
        method: payment.method,
        status: "paid",
      },
    });
  }
  const paymentRows = [...payments.values()]
    .map(({ row, minor, units, user }) => {
      row.unit = [...units].sort().join(", ");
      row.amount = display(minor);
      activities.push({
        id: "payment:" + row.id,
        kind: "payment",
        unit: row.unit,
        user,
        time: row.date,
      });
      return row;
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

  return {
    financial: {
      currency,
      expected: display(expected),
      collected: display(collected),
      outstanding: display(outstanding),
      overdue: display(overdue),
      overdueCount,
    },
    months: buckets.map((bucket) => ({
      month: bucket.month,
      collected: display(bucket.collected),
      billed: display(bucket.billed),
      outstanding: display(bucket.outstanding),
      occupancy: occupancyAt(sources, bucket.month, now),
    })),
    payments: paymentRows.slice(0, 10),
    invoices: invoices
      .sort(
        (a, b) =>
          a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id),
      )
      .slice(0, 10),
    contracts: sources.contracts.map((contract) => {
      const daysLeft = Math.round(
        (contract.endDate!.getTime() - asDate(today).getTime()) / dayMs,
      );
      return {
        id: contract.id,
        tenant: contract.tenants[0]?.tenant.name ?? "",
        unit: contract.room.unit,
        endDate: dayOf(contract.endDate!),
        daysLeft,
        status: daysLeft <= 30 ? "expiring" : "active",
      };
    }),
    activities: activities
      .sort((a, b) => b.time.localeCompare(a.time) || a.id.localeCompare(b.id))
      .slice(0, 10),
    maintenance: sources.maintenance.map((request) => ({
      id: request.id,
      unit: request.room.unit,
      description: request.description,
      status:
        request.status === "in_progress"
          ? "inProgress"
          : request.status === "completed"
            ? "done"
            : "open",
      date: request.createdAt.toISOString(),
    })),
  };
}
