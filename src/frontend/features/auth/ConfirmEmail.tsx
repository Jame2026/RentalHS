"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "../../components/ui/Button";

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
    idle: "usrVerifyIntro",
    busy: "usrVerifyIntro",
    done: "usrVerifyDone",
    invalid: "usrVerifyInvalid",
    failed: "authFailed",
  }[state];
  return (
    <div className="grid gap-4">
      <p role="status" className="khmer-safe">
        {t(message)}
      </p>
      {state !== "done" && state !== "invalid" && (
        <Button
          className="btn-primary"
          disabled={state === "busy"}
          onClick={confirm}
        >
          {t("usrVerifyButton")}
        </Button>
      )}
    </div>
  );
}
