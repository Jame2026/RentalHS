import type { AccountProfile } from "@/shared/types/dashboard.types";
import { loadMemberships } from "../../auth/memberships";
import { prisma } from "../../database/prisma";
import { sampleNotifications } from "../dashboard/dashboard.sample";

const roleKeys = {
  owner: "roleOwner",
  manager: "roleManager",
  staff: "roleStaff",
} as const;

// The header shows the strongest role the account holds.
export async function getAccountProfile(
  userId: string,
): Promise<AccountProfile> {
  const [user, memberships] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        roles: { select: { role: { select: { code: true } } } },
      },
    }),
    loadMemberships(prisma, userId),
  ]);
  const properties = await prisma.property.findMany({
    where: { id: { in: [...memberships.keys()] } },
    select: { name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  const roles = new Set(memberships.values());
  const strongest = (["owner", "manager", "staff"] as const).find((role) =>
    roles.has(role),
  );
  const admin = user?.roles.some(({ role }) => role.code === "super_admin");
  let roleKey: AccountProfile["roleKey"] = "roleMember";
  if (admin) roleKey = "roleAdmin";
  else if (strongest) roleKey = roleKeys[strongest];
  return {
    name: user?.name ?? "",
    email: user?.email ?? "",
    properties: properties.map(({ name }) => name),
    roleKey,
    demo: false,
  };
}

export const demoProfile: AccountProfile = {
  name: "",
  email: "",
  properties: ["ផ្ទះជួល A"],
  roleKey: "roleOwner",
  demo: true,
};

// No notification module exists yet, so only the demo shows sample notices.
export function getNotifications(demo: boolean) {
  return demo ? sampleNotifications() : [];
}
