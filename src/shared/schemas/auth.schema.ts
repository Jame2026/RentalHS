import { z } from "zod";

// Validate only the account fields needed for GitHub owner sign-in.
export const authSchema = z.object({
  provider: z.literal("github"),
  providerAccountId: z.string().min(1),
});
export type AuthAccount = z.infer<typeof authSchema>;
