"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { organizationSchema } from "@/shared/schemas/user-admin.schema";
import { Alert } from "@/frontend/components/ui/Alert";
import { Button } from "@/frontend/components/ui/Button";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";

/** Opens the user's own business, then the page where properties are added. */
export function BecomeOwnerForm() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [failed, setFailed] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = organizationSchema.safeParse(
      Object.fromEntries(new FormData(event.currentTarget)),
    );
    setInvalid(!input.success);
    if (!input.success) return;
    setBusy(true);
    setFailed(false);
    const response = await fetch("/api/v1/organizations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input.data),
    }).catch(() => null);
    // 409: already an owner, for example from another tab.
    if (response?.ok || response?.status === 409)
      return router.push(`/${locale}/properties`);
    setFailed(true);
    setBusy(false);
  }
  return (
    <form className="grid gap-3" noValidate onSubmit={submit}>
      {failed && <Alert>{t("authFailed")}</Alert>}
      <FormField
        label={t("ptBusinessName")}
        error={invalid && t("ptBusinessNameBad")}
      >
        {(control) => <Input name="name" maxLength={120} {...control} />}
      </FormField>
      <Button
        type="submit"
        className="btn-primary justify-self-start"
        disabled={busy}
      >
        {t("ptBecomeOwner")}
      </Button>
    </form>
  );
}
