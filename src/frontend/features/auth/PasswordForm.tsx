"use client";
import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { EnvelopeIcon } from "@/frontend/lib/icons";
import { AuthField, AuthStatus, SubmitButton } from "./login/AuthControls";
import { PasswordField } from "./login/PasswordField";

export function PasswordForm({
  mode,
}: {
  // invite: an invited user sets their first password.
  mode: "sendLink" | "reset" | "invite";
}) {
  const t = useTranslations();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [invalid, setInvalid] = useState<string[]>([]);
  const done = ["linkSent", "changed", "usrInviteDone"].includes(message);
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
      const invite = mode === "invite";
      const reset = mode === "reset" || invite;
      const token = new URLSearchParams(location.hash.slice(1)).get("token");
      const response = await fetch(
        invite
          ? "/api/v1/auth/accept-invitation"
          : "/api/v1/auth/" + (reset ? "reset" : "forgot") + "-password",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(reset ? { token, password } : { email }),
        },
      );
      if (!response.ok) {
        setMessage(
          reset && response.status === 400
            ? invite
              ? "usrInviteInvalid"
              : "invalidLink"
            : "authFailed",
        );
        return;
      }
      if (reset) history.replaceState(null, "", location.pathname);
      setMessage(invite ? "usrInviteDone" : reset ? "changed" : "linkSent");
    } catch {
      setMessage("authFailed");
    } finally {
      setBusy(false);
    }
  }
  return (
    // POST keeps the password out of the address if scripts never load.
    <form className="grid gap-4" method="post" noValidate onSubmit={submit}>
      {!done && (
        <>
          {mode === "sendLink" && (
            <AuthField
              label={t("lpEmail")}
              error={invalid.includes("email") && t("fieldEmail")}
              icon={<EnvelopeIcon aria-hidden="true" className="size-5" />}
            >
              {(control) => (
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                  maxLength={254}
                  {...control}
                />
              )}
            </AuthField>
          )}
          {mode !== "sendLink" && (
            <PasswordField
              label={t("newPassword")}
              error={invalid.includes("password") && t("fieldPassword")}
              name="password"
              autoComplete="new-password"
              required
              minLength={6}
              maxLength={128}
            />
          )}
          <SubmitButton
            label={t(mode === "invite" ? "usrSetPassword" : mode)}
            busy={busy}
          />
        </>
      )}
      <AuthStatus text={message && t(message)} done={done} />
    </form>
  );
}
