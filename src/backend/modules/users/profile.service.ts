import type { AccountProfile } from "@/shared/types/dashboard.types";
import { loadMemberships } from "../../auth/memberships";
import { loadOrganization } from "../organizations/organization.repository";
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
  const [user, memberships, organization] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        email: true,
        locale: true,
        roles: { select: { role: { select: { code: true } } } },
      },
    }),
    loadMemberships(prisma, userId),
    loadOrganization(prisma, userId),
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
  else if (organization?.role === "owner") roleKey = "roleOwner";
  return {
    name: user?.name ?? "",
    email: user?.email ?? "",
    properties: properties.map(({ name }) => name),
    roleKey,
    workspace: !!admin || !!organization || memberships.size > 0,
    demo: false,
    locale: user?.locale === "en" || user?.locale === "km" ? user.locale : null,
  };
}

export const demoProfile: AccountProfile = {
  name: "",
  email: "",
  properties: ["ផ្ទះជួល A"],
  roleKey: "roleOwner",
  workspace: true,
  demo: true,
  locale: null,
};

// No notification module exists yet, so only the demo shows sample notices.
export function getNotifications(demo: boolean) {
  return demo ? sampleNotifications() : [];
}
