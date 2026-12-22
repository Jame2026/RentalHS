import { z } from "zod";

export const authSchema = z.object({
  provider: z.literal("github"),
  providerAccountId: z.string().min(1),
});
export type AuthAccount = z.infer<typeof authSchema>;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email().max(254));
export const passwordSchema = z.string().min(6).max(128);
export const credentialsSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  remember: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .default(false)
    .transform((value) => value === true || value === "true"),
});
export const recoverySchema = z.strictObject({ email: emailSchema });
export const resetSchema = z.strictObject({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  password: passwordSchema,
});
