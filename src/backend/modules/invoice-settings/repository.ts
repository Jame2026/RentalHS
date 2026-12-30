import { isDeepStrictEqual } from "node:util";
import type { Prisma } from "@prisma/client";
import {
  initialInvoiceSettings,
  invoiceSettingsSchema,
  type InvoiceSettings,
} from "@/shared/schemas/invoice-settings";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { logActivity } from "../audit-logs/activity.service";

const settingsKey = (propertyId: string) => `invoice-settings:${propertyId}`;

export function listInvoiceProperties(propertyIds: string[]) {
  return prisma.property.findMany({
    where: { id: { in: propertyIds }, archivedAt: null },
    select: { id: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
}

async function readSettings(db: Prisma.TransactionClient, key: string) {
  const row = await db.setting.findUnique({
    where: { key },
    select: { value: true },
  });
  if (!row) return initialInvoiceSettings;
  const settings = invoiceSettingsSchema.safeParse(row.value);
  // Never silently replace an incompatible custom payee with property banking.
  if (!settings.success) throw new AppError("CONFLICT");
  return settings.data;
}

// Callers must first authorize the property for their operation (settings or print).
export async function loadInvoiceSettings(
  propertyId: string,
): Promise<InvoiceSettings> {
  if (application.demo) return initialInvoiceSettings;
  return readSettings(prisma, settingsKey(propertyId));
}

export function saveInvoiceSettings(
  propertyId: string,
  userId: string,
  { version, templates }: InvoiceSettings,
): Promise<InvoiceSettings> {
  const key = settingsKey(propertyId);
  return prisma.$transaction(async (tx) => {
    const previous = await readSettings(tx, key);
    if (previous.version !== version) throw new AppError("CONFLICT");
    if (isDeepStrictEqual(previous.templates, templates)) return previous;
    const value = { version: version + 1, templates };
    const saved =
      version === 0
        ? await tx.setting.createMany({
            data: [{ key, value }],
            skipDuplicates: true,
          })
        : await tx.setting.updateMany({
            where: { key, value: { path: ["version"], equals: version } },
            data: { value },
          });
    if (!saved.count) throw new AppError("CONFLICT");

    // Never copy account details, QR codes or template text into either log.
    const action = "invoice.settings.update";
    await logActivity(tx, {
      actorId: userId,
      propertyId,
      action,
      recordId: key,
      before: { templates: previous.version },
      after: { templates: value.version },
      messageValues: { count: templates.length },
    });
    await tx.auditLog.create({
      data: {
        userId,
        action,
        entity: "setting",
        entityId: key,
        metadata: { version: value.version, count: templates.length },
      },
    });
    return value;
  });
}
