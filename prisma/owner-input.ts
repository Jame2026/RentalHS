import { z } from "zod";
import {
  emailSchema,
  passwordSchema,
} from "../src/shared/schemas/auth.schema.ts";

// Cambodian numbers: a leading 0 or +855, then 8 or 9 digits. Spaces and
// dashes are removed so 088 244 6786 and 088-244-6786 are stored alike.
export const phoneSchema = z
  .string()
  .transform((value) => value.replace(/[\s-]/g, ""))
  .pipe(z.string().regex(/^(0|\+855)\d{8,9}$/));

export const ownerSchema = z.strictObject({
  email: emailSchema,
  phone: phoneSchema,
});

export function parseOwnerArgs(argv: string[]) {
  const values: Record<string, string> = {};
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i];
    if (flag !== "--email" && flag !== "--phone")
      return { error: "Unknown option " + flag } as const;
    values[flag.slice(2)] = argv[i + 1] ?? "";
  }
  const result = ownerSchema.safeParse(values);
  if (!result.success)
    return {
      error:
        "Give --email <address> and --phone <number>, for example --phone 012345678",
    } as const;
  return { data: result.data } as const;
}

export function checkPassword(password: string, confirmation: string) {
  if (password !== confirmation) return "Passwords do not match";
  if (!passwordSchema.safeParse(password).success)
    return "Password must be 6 to 128 characters";
  return null;
}
