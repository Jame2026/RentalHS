"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { signUpSchema } from "@/shared/schemas/user-admin.schema";
import { EnvelopeIcon, PhoneIcon, UserIcon } from "@/frontend/lib/icons";
import { AuthField, SubmitButton } from "./AuthControls";

const fields = [
  ["name", "suName", "suNameBad", UserIcon, "text", "name"],
  ["email", "lpEmail", "fieldEmail", EnvelopeIcon, "email", "email"],
  ["phone", "suPhone", "suPhoneBad", PhoneIcon, "tel", "tel"],
] as const;

/** Asks for no password: the emailed link sets it, which proves the address. */
export function SignUpForm() {
  const t = useTranslations();
  const [status, setStatus] = useState<
    "idle" | "busy" | "sent" | "limited" | "failed"
  >("idle");
  const { register, handleSubmit, formState, getValues } = useForm<
    z.input<typeof signUpSchema>,
    unknown,
    z.output<typeof signUpSchema>
  >({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: "", email: "", phone: "" },
  });

  const submit = handleSubmit(async (values) => {
    setStatus("busy");
    try {
      const response = await fetch("/api/v1/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (response.ok) setStatus("sent");
      else setStatus(response.status === 429 ? "limited" : "failed");
    } catch {
      setStatus("failed");
    }
  });

  if (status === "sent")
    return (
      <div role="status" className="grid gap-3 text-center khmer-safe">
        <EnvelopeIcon
          aria-hidden="true"
          className="mx-auto size-12 text-(--login-primary)"
        />
        <p className="text-base font-semibold">
          {t("suSent", { email: getValues("email") })}
        </p>
        <p className="text-sm text-stone-600">{t("suSentHelp")}</p>
      </div>
    );
  return (
    <form className="grid gap-4" method="post" noValidate onSubmit={submit}>
      {fields.map(([name, label, problem, Icon, type, autoComplete]) => (
        <AuthField
          key={name}
          label={t(label)}
          error={!!formState.errors[name] && t(problem)}
          icon={<Icon aria-hidden="true" className="size-5" />}
        >
          {(control) => (
            <input
              type={type}
              autoComplete={autoComplete}
              {...control}
              {...register(name)}
            />
          )}
        </AuthField>
      ))}
      <SubmitButton label={t("suSubmit")} busy={status === "busy"} />
      <p role="status" className="text-center text-sm text-red-700 khmer-safe">
        {status === "limited" && t("suLimited")}
        {status === "failed" && t("authFailed")}
      </p>
    </form>
  );
}
