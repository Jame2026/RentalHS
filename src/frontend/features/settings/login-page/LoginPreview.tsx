"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { LoginPageSettings } from "@/shared/schemas/login-page.schema";
import { LoginForm } from "../../auth/login/LoginForm";
import { LoginScreen } from "../../auth/login/LoginScreen";
import { socialOptions } from "../../auth/login/socialOptions";

const sizes = {
  lpDesktop: { width: 1280, height: 800 },
  lpMobile: { width: 390, height: 900 },
} as const;
type Size = keyof typeof sizes;

/** The real sign-in page with the unsaved settings, scaled to fit. */
export function LoginPreview({ settings }: { settings: LoginPageSettings }) {
  const t = useTranslations();
  const locale = useLocale();
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>("lpDesktop");
  const [available, setAvailable] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setAvailable(entry.contentRect.width),
    );
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);
  const { width, height } = sizes[size];
  const scale = Math.min(1, available / width);
  return (
    <section className="grid gap-3" aria-label={t("lpPreview")}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg khmer-safe">{t("lpPreview")}</h2>
        <div className="join">
          {(Object.keys(sizes) as Size[]).map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={size === name}
              className={`btn join-item btn-sm ${size === name ? "btn-primary" : ""}`}
              onClick={() => setSize(name)}
            >
              {t(name)}
            </button>
          ))}
        </div>
      </div>
      <div ref={frame} className="panel overflow-hidden">
        {/* inert: a picture of the page, not a second form to fill in. */}
        <div
          inert
          className="mx-auto overflow-hidden"
          style={{ width: width * scale, height: height * scale }}
        >
          <div
            className="grid origin-top-left"
            style={{ width, minHeight: height, transform: `scale(${scale})` }}
          >
            <LoginScreen settings={settings} locale={locale}>
              <LoginForm
                social={socialOptions(settings, {
                  google: true,
                  apple: true,
                  github: false,
                })}
              />
            </LoginScreen>
          </div>
        </div>
      </div>
    </section>
  );
}
