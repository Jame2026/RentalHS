"use client";
import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  authPages,
  type AuthPage,
  type LoginPageSettings,
} from "@/shared/schemas/login-page.schema";
import { LoginForm } from "../../auth/login/LoginForm";
import { LoginScreen } from "../../auth/login/LoginScreen";
import { SignUpForm } from "../../auth/login/SignUpForm";
import { socialOptions } from "../../auth/login/socialOptions";

const sizes = {
  lpDesktop: { width: 1280, height: 800 },
  lpMobile: { width: 390, height: 900 },
} as const;
type Size = keyof typeof sizes;
const sizeNames = Object.keys(sizes) as Size[];
const pageLabels = { signin: "lpPageSignIn", signup: "lpPageSignUp" } as const;

function Choice<T extends string>({
  options,
  value,
  label,
  onChange,
}: {
  options: readonly T[];
  value: T;
  label: (option: T) => string;
  onChange: (option: T) => void;
}) {
  return (
    <div className="join">
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          className={`btn join-item btn-sm ${option === value ? "btn-primary" : ""}`}
          onClick={() => onChange(option)}
        >
          {label(option)}
        </button>
      ))}
    </div>
  );
}

/** The real sign-in page with the unsaved settings, scaled to fit. */
export function LoginPreview({ settings }: { settings: LoginPageSettings }) {
  const t = useTranslations();
  const locale = useLocale();
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>("lpDesktop");
  const [page, setPage] = useState<AuthPage>("signin");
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg khmer-safe">{t("lpPreview")}</h2>
        <div className="flex flex-wrap gap-2">
          <Choice
            options={authPages}
            value={page}
            label={(name) => t(pageLabels[name])}
            onChange={setPage}
          />
          <Choice
            options={sizeNames}
            value={size}
            label={t}
            onChange={setSize}
          />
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
            {page === "signin" ? (
              <LoginScreen key="signin" settings={settings} locale={locale}>
                <LoginForm
                  social={socialOptions(settings, {
                    google: true,
                    apple: true,
                    github: false,
                  })}
                />
              </LoginScreen>
            ) : (
              <LoginScreen
                key="signup"
                settings={settings}
                page="signup"
                locale={locale}
                heading={t("suTitle")}
                subtitle={t("suSubtitle")}
              >
                <SignUpForm />
              </LoginScreen>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
