import { systemName } from "@/shared/constants/brand";
import { locales, type Locale } from "@/shared/constants/locales";
import {
  demoReportKey,
  mayOpenReport,
  reports,
} from "@/shared/constants/reports";
import { readReportFilters } from "@/shared/schemas/report.schema";
import type {
  ReportCard,
  ReportEntry,
  ReportView,
} from "@/shared/types/report.types";
import { localDate } from "@/shared/utils/date";
import type { Principal } from "../../auth/roles";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { reportCsv, reportFileName, reportHtml } from "./report.export";
import { runReport } from "./report.query";
import { reportSources } from "./report.sources";

type Context = { params: Promise<{ key: string }> };
const headers = { "Cache-Control": "private, no-store" };

const showSample = () =>
  process.env.NODE_ENV !== "production" || process.env.SAMPLE_REPORT === "true";
const listed = () =>
  reports.filter((report) => report.key !== demoReportKey || showSample());
const viewer = async () => (application.demo ? null : await requireAuth());
const isReady = (report: ReportEntry) =>
  report.ready && (!application.demo || report.key === demoReportKey);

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
    const cards = listed()
      .filter((report) => allowed(report, actor))
      .map(({ key, group, title, description, route, ...report }) => ({
        key,
        group,
        title,
        description,
        route,
        ready: isReady({ key, group, title, description, route, ...report }),
      })) satisfies ReportCard[];
    return Response.json({ reports: cards }, { headers });
  });

async function open({ params }: Context) {
  const actor = await viewer();
  const { key } = await params;
  const report = listed().find((entry) => entry.key === key);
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
      where: { id: { in: propertyIds } },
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
  const options = source.options ?? (await loadOptions(report, actor));
  const { propertyId, tenantId } = filters;
  const has = (rows: { id: string }[], id: string) =>
    rows.some((row) => row.id === id);
  if (
    (propertyId && !has(options.properties, propertyId)) ||
    (tenantId && !has(options.tenants, tenantId))
  )
    throw new AppError("NOT_FOUND");
  const scope = {
    propertyIds: propertyId
      ? [propertyId]
      : options.properties.map((row) => row.id),
    filters,
    today,
  };
  const { roles: _roles, ...shown } = report;
  void _roles;
  const view: ReportView = {
    report: shown,
    today,
    filters,
    options,
    ...(await runReport(prisma, source, scope, params, all)),
  };
  return { view, actor };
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
    const { view } = await loadReport(request, context, true);
    const locale = localeOf(new URL(request.url).searchParams.get("locale"));
    return new Response(reportCsv(view, locale), {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${reportFileName(view)}"`,
      },
    });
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
