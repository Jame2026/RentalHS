import type {
  LoginPageSettings,
  PublicLoginPage,
} from "@/shared/schemas/login-page.schema";
import type { SocialOption } from "./LoginForm";

/** The buttons to show. GitHub is the owner's sign-in, shown once set up. */
export function socialOptions(
  settings: LoginPageSettings,
  providers: PublicLoginPage["providers"],
): SocialOption[] {
  const shown = {
    google: settings.showGoogle,
    apple: settings.showApple,
    github: providers.github,
  };
  return (["google", "apple", "github"] as const)
    .filter((provider) => shown[provider])
    .map((provider) => ({ provider, ready: providers[provider] }));
}
