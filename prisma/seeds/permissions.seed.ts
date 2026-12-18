import type { Prisma } from "@prisma/client";
import { permissionCodes } from "../../src/shared/constants/permissions.ts";

export async function seedPermissions(
  db: Prisma.TransactionClient,
  roleId: string,
) {
  for (const code of permissionCodes) {
    const permission = await db.permission.upsert({
      where: { code },
      update: {},
      create: { code },
    });
    const key = { roleId, permissionId: permission.id };
    await db.rolePermission.upsert({
      where: { roleId_permissionId: key },
      update: {},
      create: key,
    });
  }
}
