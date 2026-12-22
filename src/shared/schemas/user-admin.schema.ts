import { z } from "zod";
import { emailSchema } from "./auth.schema";

// The roles in the roles table, highest first. "Admin Type" on the Users page
// is a user's highest one: Super Admin is a platform role (user_roles); the
// others are property roles held across the organization (memberships).
export const adminTypes = ["super_admin", "owner", "manager", "staff"] as const;
export type AdminType = (typeof adminTypes)[number];

export const userStatuses = ["active", "inactive"] as const;
export type UserStatus = (typeof userStatuses)[number];

export const lastLoginFilters = ["today", "7d", "30d", "never"] as const;
export type LastLoginFilter = (typeof lastLoginFilters)[number];

export const userSorts = ["name", "role", "status", "lastLogin"] as const;
export type UserSort = (typeof userSorts)[number];

export const userPageSizes = [10, 25, 50] as const;

// Unknown or malformed values fall back to the defaults, so a hand-edited URL
// still opens the page.
const choice = <T extends readonly [string, ...string[]]>(values: T) =>
  z.enum(values).optional().catch(undefined);

export const userListQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  role: choice(adminTypes),
  status: choice(userStatuses),
  login: choice(lastLoginFilters),
  sort: z.enum(userSorts).catch("name").default("name"),
  dir: z.enum(["asc", "desc"]).catch("asc").default("asc"),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
  size: z.coerce
    .number()
    .refine((size) => (userPageSizes as readonly number[]).includes(size))
    .catch(10)
    .default(10),
});
export type UserListQuery = z.infer<typeof userListQuerySchema>;

export const userInputSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
  email: emailSchema,
  role: z.enum(adminTypes),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[0-9+()\-\s]*$/)
    .optional()
    .default(""),
});
export type UserInput = z.infer<typeof userInputSchema>;

export const userPhotoTypes = ["image/jpeg", "image/png"] as const;
export const maxUserPhotoBytes = 2 * 1024 * 1024;

export type UserRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: AdminType;
  status: UserStatus;
  invitationPending: boolean;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  hasPhoto: boolean;
  updatedAt: string;
  // What the signed-in administrator may do to this user.
  can: { edit: boolean; deactivate: boolean; activate: boolean };
};

export type UserList = {
  rows: UserRow[];
  total: number;
  page: number;
  size: number;
  // True when the organization has no users at all, filters aside.
  empty: boolean;
  roles: AdminType[];
  me: string;
};

export type UserActivity = {
  id: string;
  action: string;
  createdAt: string;
  // Done by this user, not to them by someone else.
  bySelf: boolean;
};

export type UserDetail = UserRow & {
  createdAt: string;
  pendingEmail: string | null;
  activity: UserActivity[];
};

// "link": email is not set up, so the one-time link is shown once to copy.
// "failed": email is set up but sending failed; the user can resend.
export type UserDelivery =
  { sent: "email" } | { sent: "link"; link: string } | { sent: "failed" };

// delivery is null when the save sent no link.
export type UserSaveResult = { id: string; delivery: UserDelivery | null };
