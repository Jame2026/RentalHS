import type { Prisma } from "@prisma/client";
import {
  permissionCodes,
  propertyRoles,
  rolePermissions,
  type Permission,
  type PropertyRole,
} from "../../src/shared/constants/permissions.ts";

// Mirrors the code matrix in the database, removing grants it no longer lists.
export async function seedPermissions(
  db: Prisma.TransactionClient,
  roleIds: Record<PropertyRole, string>,
) {
  const permissionIds = {} as Record<Permission, string>;
  for (const code of permissionCodes) {
    const permission = await db.permission.upsert({
      where: { code },
      update: {},
      create: { code },
    });
    permissionIds[code] = permission.id;
  }
  for (const role of propertyRoles) {
    const roleId = roleIds[role];
    const granted = rolePermissions[role].map((code) => permissionIds[code]);
    await db.rolePermission.deleteMany({
      where: { roleId, permissionId: { notIn: granted } },
    });
    for (const permissionId of granted) {
      const key = { roleId, permissionId };
      await db.rolePermission.upsert({
        where: { roleId_permissionId: key },
        update: {},
        create: key,
      });
    }
  }
}
