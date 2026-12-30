import { z } from "zod";
import { emailSchema } from "./auth.schema";

export const adminTypes = ["super_admin", "owner", "manager", "staff"] as const;
export type AdminType = (typeof adminTypes)[number];

// Accounts without a role: signed up, but in no business yet.
export const roleFilters = [...adminTypes, "none"] as const;

export const userStatuses = ["active", "inactive"] as const;
export type UserStatus = (typeof userStatuses)[number];

export const lastLoginFilters = ["today", "7d", "30d", "never"] as const;

export const userSorts = ["name", "role", "status", "lastLogin"] as const;
export type UserSort = (typeof userSorts)[number];

export const userPageSizes = [10, 25, 50] as const;

const choice = <T extends readonly [string, ...string[]]>(values: T) =>
  z.enum(values).optional().catch(undefined);

export const userListQuerySchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  role: choice(roleFilters),
  // An organization's id, or "none". Only Super Admins can use it.
  business: z.string().trim().min(1).max(64).optional().catch(undefined),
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

export const roleChangeReasons = ["correction", "duplicate"] as const;

// An account without a role may be edited and stay without one.
export const userUpdateSchema = userInputSchema.extend({
  role: z.enum(adminTypes).nullable(),
  reason: z.enum(roleChangeReasons).optional(),
  removePhoto: z.boolean().optional(),
});
export type UserUpdate = z.infer<typeof userUpdateSchema>;

export const signUpSchema = userInputSchema.omit({ role: true });
export type SignUpInput = z.infer<typeof signUpSchema>;

export const organizationSchema = z.strictObject({
  name: z.string().trim().min(1).max(120),
});

export const userPhotoTypes = ["image/jpeg", "image/png"] as const;
export const maxUserPhotoBytes = 2 * 1024 * 1024;

export type UserRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: AdminType | null;
  // Names of the user's businesses. Always empty for owners looking.
  businesses: string[];
  status: UserStatus;
  invitationPending: boolean;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  hasPhoto: boolean;
  // Outside the administrator's business, so the role cannot be changed here.
  roleFixed: boolean;
  updatedAt: string;
  can: { edit: boolean; deactivate: boolean; activate: boolean };
};

export type UserList = {
  rows: UserRow[];
  total: number;
  page: number;
  size: number;
  empty: boolean;
  roles: AdminType[];
  // Every business, for a Super Admin to filter by; null for owners.
  businesses: { id: string; name: string }[] | null;
  me: string;
};

export type UserActivity = {
  id: string;
  action: string;
  createdAt: string;
  bySelf: boolean;
};

export type UserDetail = UserRow & {
  createdAt: string;
  pendingEmail: string | null;
  activity: UserActivity[];
};

export type UserDelivery =
  { sent: "email" } | { sent: "link"; link: string } | { sent: "failed" };

export type UserSaveResult = { id: string; delivery: UserDelivery | null };
