import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { cookies } from "next/headers";
import { aptosStyles } from "@/frontend/fonts/aptos";
import { PreloadFonts } from "@/frontend/fonts/PreloadFonts";
import "@/frontend/styles/globals.css";
import { systemName } from "@/shared/constants/brand";
import { ThemeProvider } from "@/frontend/providers/ThemeProvider";

export const metadata = { title: systemName };

export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const dark = (await cookies()).get("theme")?.value === "dark";
  return (
    <html lang={await getLocale()} data-theme={dark ? "dark" : "light"}>
      <head>
        <style>{await aptosStyles()}</style>
        <PreloadFonts />
      </head>
      {/* Browser extensions add attributes to <body> before hydration. This
          ignores only <body>'s own attributes, not its children. */}
      <body suppressHydrationWarning>
        <NextIntlClientProvider>
          <ThemeProvider initialDark={dark}>{children}</ThemeProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
