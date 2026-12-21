"use client";
import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { Input } from "../../components/ui/Input";

export function PasswordForm({
  mode,
}: {
  mode: "signIn" | "sendLink" | "reset";
}) {
  const t = useTranslations();
  const locale = useLocale();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [invalid, setInvalid] = useState<string[]>([]);
  const done = message === "linkSent" || message === "changed";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    // The browser checks the rules; the page shows them in its own language.
    const wrong = [...event.currentTarget.querySelectorAll("input")].filter(
      (input) => !input.validity.valid,
    );
    setInvalid(wrong.map((input) => input.name));
    if (wrong.length) {
      setMessage("");
      wrong[0].focus();
      return;
    }
    const data = new FormData(event.currentTarget);
    const email = data.get("email"),
      password = data.get("password");
    setBusy(true);
    setMessage("");
    try {
      if (mode === "signIn") {
        const result = await signIn("credentials", {
          email,
          password,
          redirect: false,
        });
        if (!result?.ok || result.error) setMessage("loginFailed");
        else {
          // Start with a fresh router cache after the authenticated identity changes.
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.assign("/" + locale + "/dashboard");
        }
        return;
      }
      const reset = mode === "reset";
      const token = new URLSearchParams(location.hash.slice(1)).get("token");
      const response = await fetch(
        "/api/v1/auth/" + (reset ? "reset" : "forgot") + "-password",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reset ? { token, password } : { email }),
        },
      );
      if (!response.ok) {
        setMessage(
          reset && response.status === 400 ? "invalidLink" : "authFailed",
        );
        return;
      }
      if (reset) history.replaceState(null, "", location.pathname);
      setMessage(reset ? "changed" : "linkSent");
    } catch {
      setMessage("authFailed");
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="grid gap-4" noValidate onSubmit={submit}>
      {!done && (
        <>
          {mode !== "reset" && (
            <FormField
              label={t("authEmail")}
              error={invalid.includes("email") && t("fieldEmail")}
            >
              {(control) => (
                <Input
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                  maxLength={254}
                  {...control}
                />
              )}
            </FormField>
          )}
          {mode !== "sendLink" && (
            <FormField
              label={t(mode === "reset" ? "newPassword" : "authPassword")}
              error={invalid.includes("password") && t("fieldPassword")}
            >
              {(control) => (
                <Input
                  type="password"
                  name="password"
                  autoComplete={
                    mode === "reset" ? "new-password" : "current-password"
                  }
                  required
                  minLength={6}
                  maxLength={128}
                  {...control}
                />
              )}
            </FormField>
          )}
          <Button type="submit" disabled={busy} className="btn-primary">
            {t(mode)}
          </Button>
        </>
      )}
      <div role="status">{message && t(message)}</div>
    </form>
  );
}
