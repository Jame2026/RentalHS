import { getTranslations } from "next-intl/server";
import { ApiReadError, readApi } from "@/frontend/lib/server-api";
import { Alert } from "@/frontend/components/ui/Alert";
import { NotificationLogsPage } from "@/frontend/features/notifications/NotificationLogsPage";
import { notificationLogQuerySchema } from "@/shared/schemas/notification-log.schema";
import type { NotificationLogList } from "@/shared/types/notification-log.types";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const parsed = notificationLogQuerySchema.safeParse({
    q: typeof params.q === "string" ? params.q : undefined,
    type: typeof params.type === "string" ? params.type : undefined,
    channel: typeof params.channel === "string" ? params.channel : undefined,
    status: typeof params.status === "string" ? params.status : undefined,
    from: typeof params.from === "string" ? params.from : undefined,
    to: typeof params.to === "string" ? params.to : undefined,
    propertyId:
      typeof params.propertyId === "string" ? params.propertyId : undefined,
    page: typeof params.page === "string" ? params.page : undefined,
    selected: typeof params.selected === "string" ? params.selected : undefined,
  });
  const query = parsed.success ? parsed.data : { page: 1 };

  const apiQuery: Record<string, string> = {};
  if (query.q) apiQuery.q = query.q;
  if (query.type) apiQuery.type = query.type;
  if (query.channel) apiQuery.channel = query.channel;
  if (query.status) apiQuery.status = query.status;
  if (query.from) apiQuery.from = query.from;
  if (query.to) apiQuery.to = query.to;
  if (query.propertyId) apiQuery.propertyId = query.propertyId;
  if (query.page > 1) apiQuery.page = String(query.page);
  if (query.selected) apiQuery.selected = query.selected;

  const list = await readApi<NotificationLogList>(
    "notification-logs",
    apiQuery,
  ).catch((error: unknown) => {
    if (error instanceof ApiReadError) return error;
    throw error;
  });

  if (list instanceof ApiReadError) {
    const t = await getTranslations();
    return (
      <Alert>
        {list.code === "FORBIDDEN" ? t("notifDenied") : t("notifError")}
      </Alert>
    );
  }

  return <NotificationLogsPage list={list} query={query} />;
}
