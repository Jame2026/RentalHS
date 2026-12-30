import { z } from "zod";
import { locales } from "@/shared/constants/locales";
import { localDate } from "@/shared/utils/date";
import { idSchema } from "@/shared/utils/validation";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { requestLocale } from "../../lib/request-locale";
import { loadAdminActor } from "../users/user.repository";
import { activityCsv } from "./activity.csv";
import {
  readActivity,
  readActivityDetail,
  type ActivityScope,
} from "./activity.repository";
import { logActivity } from "./activity.service";

export async function activityScope(): Promise<ActivityScope> {
  const principal = await requireAuth();
  const { organizationId, role } = await loadAdminActor(prisma, principal);
  const platform = role === "super_admin";
  if (platform || (organizationId && principal.ownsOrganization)) {
    return { admin: true, organizationId, propertyIds: [], platform };
  }

  // A manager may also have staff-only access at other properties.
  const propertyIds = [...principal.memberships]
    .filter(([, membership]) => membership === "manager")
    .map(([id]) => id);
  if (role !== "manager" || !propertyIds.length)
    throw new AppError("FORBIDDEN");
  return { admin: false, organizationId, propertyIds, platform: false };
}

const headers = { "Cache-Control": "private, no-store" };

export function getActivityLogs(request: Request) {
  return handleRequest(async () => {
    const scope = await activityScope();
    const params = new URL(request.url).searchParams;
    return Response.json(await readActivity(prisma, scope, params), {
      headers,
    });
  });
}

export function getActivityLogsCsv(request: Request) {
  return handleRequest(async () => {
    const scope = await activityScope();
    if (!scope.admin) throw new AppError("FORBIDDEN");
    const params = new URL(request.url).searchParams;
    const locale = z.enum(locales).safeParse(params.get("locale") ?? requestLocale(request));
    if (!locale.success) throw new AppError("INVALID_INPUT");

    const { rows } = await readActivity(prisma, scope, params, true);
    const response = new Response(activityCsv(rows, locale.data), {
      headers: {
        ...headers,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="activity-logs-${localDate()}.csv"`,
      },
    });

    // Keep the export out of its own results and never release an unaudited file.
    const { userId } = await requireAuth();
    await prisma.$transaction((tx) =>
      logActivity(tx, {
        actorId: userId,
        organizationId: scope.organizationId,
        action: "activity.export",
        messageValues: { count: rows.length },
      }),
    );
    return response;
  });
}

export function getActivityLog(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  return handleRequest(async () => {
    const scope = await activityScope();
    const id = idSchema.safeParse((await params).id);
    if (!id.success) throw new AppError("INVALID_INPUT");
    const entry = await readActivityDetail(prisma, scope, id.data);
    if (!entry) throw new AppError("NOT_FOUND");
    return Response.json(entry, { headers });
  });
}
