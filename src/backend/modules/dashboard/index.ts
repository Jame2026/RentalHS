import { application } from "../../config/application";
import { requirePermission } from "../../guards/require-permission";
import { prisma } from "../../database/prisma";
import { sample } from "./sample";
export async function loadRentals() {
  if (application.demo) return sample;
  await requirePermission("rooms:read");
  return prisma.rental.findMany({ orderBy: { unit: "asc" } });
}
