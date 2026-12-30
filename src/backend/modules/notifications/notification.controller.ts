import { z } from "zod";
import {
  notificationChannels,
  notificationLogQuerySchema,
} from "@/shared/schemas/notification-log.schema";
import { notificationSettingsSchema } from "@/shared/schemas/notification-settings.schema";
import { permittedProperties } from "../../auth/authorize";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import {
  retryFailedNotifications,
  sendAgainNotification,
} from "./notification.actions";
import { getChannelAvailability } from "./notification.channels";
import {
  loadNotificationSettings,
  saveNotificationSettings,
} from "./notification.events";
import {
  findNotificationLog,
  listNotificationLogs,
  type NotificationViewOptions,
} from "./notification.repository";

type Context = { params: Promise<{ id: string }> };

const sendAgainBodySchema = z.object({
  channel: z.enum(notificationChannels),
  confirmAlreadySent: z.boolean().optional(),
});

const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

async function resolveViewer() {
  const actor = await requireAuth();
  const readPropertyIds = permittedProperties(actor, "notifications:read");
  if (!readPropertyIds.length) throw new AppError("FORBIDDEN");
  const sendPropertyIds = permittedProperties(actor, "notifications:send");
  const ownerPropertyIds = new Set<string>();
  for (const [propertyId, role] of actor.memberships) {
    if (role === "owner") ownerPropertyIds.add(propertyId);
  }
  const canSend = sendPropertyIds.length > 0;
  const canViewTechnicalError =
    actor.ownsOrganization || ownerPropertyIds.size > 0;
  const options: NotificationViewOptions = {
    canSend,
    canViewTechnicalError,
    // Staff (read-only) always see masked contacts.
    contactsMasked: !canSend,
    ownerPropertyIds,
  };
  return { actor, readPropertyIds, sendPropertyIds, options };
}

export const getNotificationLogs = (request: Request) =>
  handleRequest(async () => {
    const { readPropertyIds, options } = await resolveViewer();
    const raw = Object.fromEntries(new URL(request.url).searchParams);
    const parsed = notificationLogQuerySchema.safeParse(raw);
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    const query = parsed.data;
    if (query.propertyId && !readPropertyIds.includes(query.propertyId)) {
      throw new AppError("NOT_FOUND");
    }
    const result = await listNotificationLogs(
      prisma,
      readPropertyIds,
      query,
      options,
      getChannelAvailability(),
    );
    return json(result);
  });

export const getNotificationLog = (_request: Request, { params }: Context) =>
  handleRequest(async () => {
    const { readPropertyIds, options } = await resolveViewer();
    const { id } = await params;
    if (!id || id.length > 64) throw new AppError("INVALID_INPUT");
    return json(await findNotificationLog(prisma, readPropertyIds, id, options));
  });

export const postSendAgain = (request: Request, { params }: Context) =>
  handleRequest(async () => {
    const { actor, sendPropertyIds } = await resolveViewer();
    if (!sendPropertyIds.length) throw new AppError("FORBIDDEN");
    const { id } = await params;
    if (!id || id.length > 64) throw new AppError("INVALID_INPUT");
    const parsed = sendAgainBodySchema.safeParse(await readJson(request));
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    const result = await sendAgainNotification(
      prisma,
      actor.userId,
      sendPropertyIds,
      id,
      parsed.data,
    );
    if (!result.ok) {
      return json(result, result.reason === "confirm_required" ? 409 : 422);
    }
    return json(result, 202);
  });

export const postRetryFailed = (request: Request) =>
  handleRequest(async () => {
    const { actor, sendPropertyIds } = await resolveViewer();
    if (!sendPropertyIds.length) throw new AppError("FORBIDDEN");
    const raw = await readJson(request).catch(() => ({}));
    const parsed = notificationLogQuerySchema.safeParse(raw ?? {});
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    const result = await retryFailedNotifications(
      prisma,
      actor.userId,
      sendPropertyIds,
      parsed.data,
    );
    return json(result, 202);
  });

export const getNotificationSettings = () =>
  handleRequest(async () => {
    const { options } = await resolveViewer();
    if (!options.canSend) throw new AppError("FORBIDDEN");
    return json({
      settings: await loadNotificationSettings(prisma),
      channels: getChannelAvailability(),
    });
  });

export const putNotificationSettings = (request: Request) =>
  handleRequest(async () => {
    const { actor, options } = await resolveViewer();
    if (!options.canViewTechnicalError) throw new AppError("FORBIDDEN");
    const parsed = notificationSettingsSchema.safeParse(await readJson(request));
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    const saved = await saveNotificationSettings(prisma, parsed.data);
    await prisma.auditLog.create({
      data: {
        userId: actor.userId,
        action: "notification.settings.update",
        entity: "setting",
        entityId: "notifications.settings",
        metadata: saved,
      },
    });
    return json({ settings: saved });
  });
