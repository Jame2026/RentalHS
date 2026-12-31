import type { Router } from "express";
import { z } from "zod";
import { billingQuerySchema } from "@/shared/schemas/billing.schema";
import { inventoryQuerySchema } from "@/shared/schemas/inventory.schema";
import { propertyListSchema } from "@/shared/schemas/property.schema";
import { getAccountSession } from "../auth/session";
import { application } from "../config/application";
import { AppError } from "../errors/app-error";
import { handleRequest } from "../errors/error-handler";
import { getBillingPage } from "../modules/billing";
import { getMeterReadingsPage } from "../modules/meters/meter.service";
import { getDashboardData, getOwnerRentals } from "../modules/dashboard";
import { getInventoryOptions, getInventoryView } from "../modules/inventory";
import { getInquiryNotifications } from "../modules/listings/listing.service";
import { getProperties, getPropertyExportRecords } from "../modules/properties";
import { getRoomFormOptions } from "../modules/rooms";
import {
  getRegistrationProperties,
  getRegistrationRooms,
  getTenantProfile,
  getUnassignedTenant,
  getUnassignedTenants,
} from "../modules/tenants";
import {
  demoProfile,
  getAccountProfile,
  getNotifications,
} from "../modules/users/profile.service";
import { adapt } from "./web-adapter";

const headers = { "Cache-Control": "private, no-store" };
const id = z.string().min(1).max(128);

function read<T extends z.ZodType>(
  schema: T,
  load: (query: z.output<T>) => Promise<unknown>,
) {
  return adapt((request: Request) =>
    handleRequest(async () => {
      if (!application.demo && !(await getAccountSession())?.user?.id)
        throw new AppError("UNAUTHENTICATED");
      const parsed = schema.safeParse(
        Object.fromEntries(new URL(request.url).searchParams),
      );
      if (!parsed.success) throw new AppError("INVALID_INPUT");
      return Response.json(await load(parsed.data), { headers });
    }),
  );
}

export function registerViewRoutes(router: Router) {
  router.get(
    "/v1/viewer",
    adapt(() =>
      handleRequest(async () => {
        const session = await getAccountSession();
        const demo = application.demo;
        const profile = session?.user?.id
          ? await getAccountProfile(session.user.id)
          : demo
            ? demoProfile
            : null;
        // Every page loads this, so a failing bell must not take them down.
        const notifications = session?.user?.id
          ? await getInquiryNotifications().catch((error: unknown) => {
              console.error("Inquiry notifications failed", error);
              return [];
            })
          : getNotifications(demo);
        return Response.json(
          { demo, session, profile, notifications },
          { headers },
        );
      }),
    ),
  );
  const empty = z.strictObject({});
  router.get(
    "/v1/dashboard",
    read(empty, () => getDashboardData()),
  );
  router.get("/v1/rentals", read(empty, getOwnerRentals));
  router.get(
    "/v1/room-options",
    read(z.strictObject({ propertyId: id.optional() }), ({ propertyId }) =>
      getRoomFormOptions(propertyId),
    ),
  );
  router.get("/v1/unassigned-tenants", read(empty, getUnassignedTenants));
  router.get(
    "/v1/tenant-profile",
    read(z.strictObject({ roomId: id }), ({ roomId }) =>
      getTenantProfile(roomId),
    ),
  );
  router.get(
    "/v1/tenant-registration",
    read(z.strictObject({ tenant: id.optional() }), async ({ tenant }) => {
      const [rooms, properties, person] = await Promise.all([
        getRegistrationRooms(),
        getRegistrationProperties(),
        tenant ? getUnassignedTenant(tenant) : null,
      ]);
      return { rooms, properties, tenant: person };
    }),
  );
  router.get("/v1/billing-view", read(billingQuerySchema, getBillingPage));
  router.get(
    "/v1/meter-readings-view",
    read(billingQuerySchema, getMeterReadingsPage),
  );
  router.get(
    "/v1/property-list",
    read(propertyListSchema, async ({ archived }) => {
      const [list, exportRecords] = await Promise.all([
        getProperties(archived),
        getPropertyExportRecords(archived),
      ]);
      return { list, exportRecords };
    }),
  );
  router.get(
    "/v1/inventory-options",
    read(z.strictObject({}), getInventoryOptions),
  );
  router.get(
    "/v1/inventory-view",
    read(inventoryQuerySchema, getInventoryView),
  );
}
