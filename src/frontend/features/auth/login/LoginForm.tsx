"use client";
import { useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { credentialsSchema } from "@/shared/schemas/auth.schema";
import type { SocialProvider } from "@/shared/schemas/login-page.schema";
import {
  EnvelopeIcon,
  EyeIcon,
  EyeSlashIcon,
  LockClosedIcon,
} from "@/frontend/lib/icons";
import { AuthField, authLink, SubmitButton } from "./AuthControls";
import { SocialIcon } from "./SocialIcon";

export type SocialOption = { provider: SocialProvider; ready: boolean };

const socialLabels: Record<SocialProvider, string> = {
  google: "lpGoogle",
  apple: "lpApple",
  github: "login",
};
export function LoginForm({
  social,
  initialError,
}: {
  social: SocialOption[];
  initialError?: string;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [message, setMessage] = useState(initialError ? t(initialError) : "");
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const { register, handleSubmit, formState } = useForm<
    z.input<typeof credentialsSchema>,
    unknown,
    z.output<typeof credentialsSchema>
  >({
    resolver: zodResolver(credentialsSchema),
    defaultValues: { email: "", password: "", remember: false },
  });
  const { errors } = formState;

  // Stays busy after success, until the next page replaces this one.
  async function attempt(run: () => Promise<string | void>) {
    setBusy(true);
    setMessage("");
    const failure = await run().catch(() => "authFailed");
    if (!failure) return;
    setMessage(t(failure));
    setBusy(false);
  }

  const submit = handleSubmit((values) =>
    attempt(async () => {
      const result = await signIn("credentials", {
        ...values,
        redirect: false,
      });
      if (!result?.ok || result.error) return "loginFailed";
      // Start with a fresh router cache after the authenticated identity changes.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/${locale}/dashboard`);
    }),
  );

  function continueWith({ provider, ready }: SocialOption) {
    if (!ready) return setMessage(t("lpNotSetUp"));
    void attempt(async () => {
      await signIn(provider, { redirectTo: `/${locale}/dashboard` });
    });
  }

  const EyeToggle = visible ? EyeSlashIcon : EyeIcon;
  return (
    <div className="grid gap-5">
      {social.length > 0 && (
        <>
          <div className="grid gap-3">
            {social.map((option) => (
              <button
                key={option.provider}
                type="button"
                disabled={busy}
                onClick={() => continueWith(option)}
                className="btn h-12 w-full gap-4 rounded-full border-stone-300 bg-white/60 text-base font-medium shadow-sm hover:border-stone-400 hover:bg-white"
              >
                <SocialIcon provider={option.provider} />
                {t(socialLabels[option.provider])}
              </button>
            ))}
          </div>
          <div className="divider my-0 text-sm text-stone-600 khmer-safe before:h-px before:bg-stone-300 after:h-px after:bg-stone-300">
            {t("lpOrEmail")}
          </div>
        </>
      )}
      {/* POST keeps the password out of the address if scripts never load. */}
      <form className="grid gap-4" method="post" noValidate onSubmit={submit}>
        <AuthField
          label={t("lpEmail")}
          error={!!errors.email && t("fieldEmail")}
          icon={<EnvelopeIcon aria-hidden="true" className="size-5" />}
        >
          {(control) => (
            <input
              type="email"
              autoComplete="username"
              {...control}
              {...register("email")}
            />
          )}
        </AuthField>
        <AuthField
          label={t("authPassword")}
          error={!!errors.password && t("fieldPassword")}
          icon={<LockClosedIcon aria-hidden="true" className="size-5" />}
        >
          {(control) => (
            <>
              <input
                type={visible ? "text" : "password"}
                autoComplete="current-password"
                {...control}
                {...register("password")}
              />
              <button
                type="button"
                aria-label={t("lpShowPassword")}
                aria-pressed={visible}
                onClick={() => setVisible(!visible)}
                className="btn btn-ghost btn-circle btn-sm -mr-1.5"
              >
                <EyeToggle aria-hidden="true" className="size-5" />
              </button>
            </>
          )}
        </AuthField>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <label className="flex cursor-pointer items-center gap-2 font-normal khmer-safe">
            <input
              type="checkbox"
              className="checkbox checkbox-sm rounded border-stone-500 checked:border-(--login-primary) checked:bg-(--login-primary) checked:text-white"
              {...register("remember")}
            />
            {t("lpRemember")}
          </label>
          <Link className={authLink} href={`/${locale}/forgot-password`}>
            {t("forgot")}
          </Link>
        </div>
        <SubmitButton label={t("lpLogin")} busy={busy} />
        <p
          role="status"
          className="text-center text-sm text-red-700 khmer-safe"
        >
          {message}
        </p>
      </form>
      <p className="text-center text-sm text-stone-600 khmer-safe">
        {t("lpNoAccount")}{" "}
        <Link className={authLink} href={`/${locale}/register`}>
          {t("lpSignUp")}
        </Link>
      </p>
    </div>
  );
}
