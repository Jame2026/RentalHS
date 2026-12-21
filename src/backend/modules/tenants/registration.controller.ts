import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { tenantRegistrationSchema } from "@/shared/schemas/tenant-registration.schema";
import type { RegistrationRoom } from "@/shared/types/tenant-registration.types";
import { permittedProperties } from "../../auth/authorize";
import { getAccountSession } from "../../auth/session";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import { sample } from "../dashboard/sample";
import { registerTenant, vacantRooms } from "./registration.repository";

export function postRegistration(request: Request) {
  return handleRequest(async () => {
    const actor = await requireAuth();
    const propertyIds = permittedProperties(actor, "tenants:update");
    if (!propertyIds.length) throw new AppError("FORBIDDEN");
    const result = tenantRegistrationSchema.safeParse(await readJson(request));
    if (!result.success) throw new AppError("INVALID_INPUT");
    const saved = await registerTenant(
      prisma,
      {
        userId: actor.userId,
        propertyIds,
        moneyPropertyIds: permittedProperties(actor, "payments:record"),
      },
      result.data,
    );
    return Response.json(saved, {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  });
}

// Vacant rooms the signed-in user may fill, with their meters.
export async function getRegistrationRooms(): Promise<RegistrationRoom[]> {
  if (application.demo)
    return sample.map(({ id, unit, rent }) => ({
      id,
      unit,
      rent,
      property: "ផ្ទះជួល A",
      electricity: { serial: unit + "-E", value: "1200", date: "2026-11-30" },
      water: null,
      canRecordMoney: true,
    }));
  if (!(await getAccountSession())) redirect(`/${await getLocale()}/login`);
  const actor = await requireAuth();
  const money = permittedProperties(actor, "payments:record");
  const rooms = await vacantRooms(
    prisma,
    permittedProperties(actor, "tenants:update"),
  );
  return rooms.map(({ propertyId, ...room }) => ({
    ...room,
    canRecordMoney: money.includes(propertyId),
  }));
}
