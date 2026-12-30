import { logExport } from "../audit-logs/export.activity";
import { systemName } from "@/shared/constants/brand";
import { locales, type Locale } from "@/shared/constants/locales";
import { mayOpenReport, reports } from "@/shared/constants/reports";
import { readReportFilters } from "@/shared/schemas/report.schema";
import type {
  ReportCard,
  ReportEntry,
  ReportView,
} from "@/shared/types/report.types";
import { localDate } from "@/shared/utils/date";
import { mayCreateProperty, permittedProperties } from "../../auth/authorize";
import type { Principal } from "../../auth/roles";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { startDueRenewals } from "../contracts/contract.rollover";
import { reportCsv, reportFileName, reportHtml } from "./report.export";
import { runReport } from "./report.query";
import { reportSources } from "./report.sources";

type Context = { params: Promise<{ key: string }> };
const headers = { "Cache-Control": "private, no-store" };

const viewer = async () => (application.demo ? null : await requireAuth());
// Reports read real records, so demo mode has none.
const isReady = (report: ReportEntry) => report.ready && !application.demo;

const allowed = (report: ReportEntry, actor: Principal | null) =>
  !actor ||
  mayOpenReport(
    report,
    actor.ownsOrganization
      ? [...actor.memberships.values(), "owner"]
      : actor.memberships.values(),
  );

export const getReports = () =>
  handleRequest(async () => {
    const actor = await viewer();
    const cards = reports
      .filter((report) => allowed(report, actor))
      .map((report): ReportCard => {
        const { key, group, title, description, route } = report;
        const ready = isReady(report);
        return { key, group, title, description, route, ready };
      });
    return Response.json({ reports: cards }, { headers });
  });

async function open({ params }: Context) {
  const actor = await viewer();
  const { key } = await params;
  const report = reports.find((entry) => entry.key === key);
  if (!report) throw new AppError("NOT_FOUND");
  if (!allowed(report, actor)) throw new AppError("FORBIDDEN");
  const source = reportSources[key];
  if (!isReady(report) || !source) throw new AppError("NOT_FOUND");
  return { actor, report, source };
}

async function loadOptions(report: ReportEntry, actor: Principal | null) {
  const propertyIds = [...(actor?.memberships ?? [])]
    .filter(([, role]) => report.roles.includes(role))
    .map(([id]) => id);
  const select = { id: true, name: true, nameKm: true } as const;
  const [properties, tenants] = await Promise.all([
    prisma.property.findMany({
      where: { id: { in: propertyIds }, archivedAt: null, deletedAt: null },
      select,
      orderBy: { name: "asc" },
    }),
    report.filters.some(({ kind }) => kind === "tenant")
      ? prisma.tenant.findMany({
          where: {
            OR: [
              { propertyId: { in: propertyIds } },
              {
                contracts: {
                  some: {
                    contract: {
                      room: { floor: { propertyId: { in: propertyIds } } },
                    },
                  },
                },
              },
            ],
          },
          select,
          orderBy: { name: "asc" },
        })
      : [],
  ]);
  return { properties, tenants };
}

async function loadReport(request: Request, context: Context, all = false) {
  const { actor, report, source } = await open(context);
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const today = localDate();
  const filters = readReportFilters(report, params, today);
  if (!filters) throw new AppError("INVALID_INPUT");
  const options = await loadOptions(report, actor);
  const { propertyId, tenantId } = filters;
  const has = (rows: { id: string }[], id: string) =>
    rows.some((row) => row.id === id);
  if (
    (propertyId && !has(options.properties, propertyId)) ||
    (tenantId && !has(options.tenants, tenantId))
  )
    throw new AppError("NOT_FOUND");
  // Renewals whose day has come start first, as on every page with contracts.
  await startDueRenewals(prisma, today);
  const scope = {
    propertyIds: propertyId
      ? [propertyId]
      : options.properties.map((row) => row.id),
    ledgerIds: actor ? permittedProperties(actor, "invoices:read") : [],
    filters,
    today,
  };
  const { roles: _roles, ...shown } = report;
  void _roles;
  const view: ReportView = {
    report: shown,
    siblings: reports
      .filter(
        (entry) =>
          entry.group === report.group &&
          isReady(entry) &&
          allowed(entry, actor),
      )
      .map(({ key, title, route }) => ({ key, title, route })),
    canAddProperty: !!actor && mayCreateProperty(actor),
    today,
    filters,
    options,
    ...(await runReport(prisma, source, scope, params, all)),
  };
  return { view, actor, propertyIds: scope.propertyIds };
}

const localeOf = (value: string | null): Locale =>
  locales.find((locale) => locale === value) ?? "km";

export const getReportAccess = (_request: Request, context: Context) =>
  handleRequest(async () => {
    await open(context);
    return Response.json({ ok: true }, { headers });
  });

export const getReport = (request: Request, context: Context) =>
  handleRequest(async () =>
    Response.json((await loadReport(request, context)).view, { headers }),
  );

export const getReportCsv = (request: Request, context: Context) =>
  handleRequest(async () => {
    const { view, propertyIds } = await loadReport(request, context, true);
    const locale = localeOf(new URL(request.url).searchParams.get("locale"));
    const response = new Response(reportCsv(view, locale), {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${reportFileName(view)}"`,
      },
    });
    await logExport("report.export", view.report.key, propertyIds);
    return response;
  });

export const printReport = (
  request: Request,
  context: { params: Promise<{ key: string; locale: string }> },
) =>
  handleRequest(async () => {
    const { locale } = await context.params;
    if (!locales.some((known) => known === locale))
      throw new AppError("NOT_FOUND");
    const { view, actor } = await loadReport(request, context, true);
    const [organization, user] = actor
      ? await Promise.all([
          prisma.organization.findUnique({
            where: { id: actor.organizationId ?? "" },
            select: { name: true },
          }),
          prisma.user.findUnique({
            where: { id: actor.userId },
            select: { name: true, email: true },
          }),
        ])
      : [];
    const by = {
      company: organization?.name || systemName,
      user: user?.name || user?.email || "—",
    };
    return new Response(await reportHtml(view, localeOf(locale), by), {
      headers: { ...headers, "Content-Type": "text/html; charset=utf-8" },
    });
  });
