import { redirect } from "next/navigation";
import { getLocale } from "next-intl/server";
import { getSession } from "../../auth/session";
import { application } from "../../config/application";
import { requirePermission } from "../../guards/require-permission";
import { rentals } from "../rooms/room.repository";
import { sample } from "./sample";
export async function loadRentals() {
  if (application.demo) return sample;
  await requirePermission("rooms:read");
  return rentals.list();
}

export async function getOwnerRentals() {
  if (!application.demo && !(await getSession()))
    redirect(`/${await getLocale()}/login`);
  return loadRentals();
}
