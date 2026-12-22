import type { CSSProperties, ReactNode } from "react";
import {
  localized,
  type AuthPage,
  type LoginPageSettings,
} from "@/shared/schemas/login-page.schema";
import { LanguageSwitcher } from "@/frontend/components/common/LanguageSwitcher";
import { BrandLogo } from "./BrandLogo";
import { ImageCarousel } from "./ImageCarousel";

/**
 * The sign-in layout. It follows the width of its container, not the window,
 * so the settings preview shows the same page at any size. The brand colors
 * are light, so the page keeps the light theme.
 */
export function LoginScreen({
  settings,
  page = "signin",
  locale,
  heading = localized(settings.heading, locale),
  subtitle = localized(settings.subtitle, locale),
  children,
}: {
  settings: LoginPageSettings;
  page?: AuthPage;
  locale: string;
  // The sign-up page brings its own; the settings hold those for sign-in.
  heading?: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const colors = {
    "--login-primary": settings.colors.primary,
    "--login-background": settings.colors.background,
    "--login-panel": settings.colors.panel,
  } as CSSProperties;
  return (
    <div data-theme="light" className="@container grid" style={colors}>
      <div className="grid items-start bg-(--login-background) text-stone-900 @3xl:place-items-center @3xl:p-6">
        <div className="grid w-full max-w-[1100px] bg-(--login-panel) @3xl:min-h-[650px] @3xl:grid-cols-[2fr_3fr] @3xl:overflow-hidden @3xl:rounded-[40px] @3xl:border @3xl:border-white/80 @3xl:shadow-2xl @3xl:shadow-stone-900/15 @5xl:grid-cols-2">
          <ImageCarousel settings={settings} page={page} locale={locale} />
          <div className="relative z-40 -mt-6 grid place-items-center rounded-t-[28px] bg-(--login-panel) px-6 py-12 @3xl:mt-0 @3xl:rounded-none @3xl:px-10 @3xl:py-8">
            <LanguageSwitcher className="btn btn-ghost btn-sm absolute top-4 right-5 font-normal" />
            <div className="grid w-full max-w-[420px] gap-6">
              <div className="grid justify-items-center gap-1 text-center">
                <BrandLogo settings={settings} />
                <h1 className="mt-3 text-3xl font-bold tracking-tight khmer-safe">
                  {heading}
                </h1>
                <p className="text-base text-stone-600 khmer-safe">
                  {subtitle}
                </p>
              </div>
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
