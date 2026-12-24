"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { AuthStatus, SubmitButton } from "./login/AuthControls";

// Confirms only on a click, so mail scanners that open links cannot use the
// one-time token.
export function ConfirmEmail() {
  const t = useTranslations();
  const [state, setState] = useState<
    "idle" | "busy" | "done" | "invalid" | "failed"
  >("idle");
  async function confirm() {
    setState("busy");
    const token = new URLSearchParams(location.hash.slice(1)).get("token");
    try {
      const response = await fetch("/api/v1/auth/confirm-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (response.ok) history.replaceState(null, "", location.pathname);
      setState(
        response.ok
          ? "done"
          : response.status === 400 || response.status === 409
            ? "invalid"
            : "failed",
      );
    } catch {
      setState("failed");
    }
  }
  const message = {
    idle: "",
    busy: "",
    done: "usrVerifyDone",
    invalid: "usrVerifyInvalid",
    failed: "authFailed",
  }[state];
  return (
    <div className="grid gap-4">
      {state !== "done" && state !== "invalid" && (
        <SubmitButton
          label={t("usrVerifyButton")}
          busy={state === "busy"}
          onClick={confirm}
        />
      )}
      <AuthStatus text={message && t(message)} done={state === "done"} />
    </div>
  );
}
