"use client";
import { useState, type ComponentProps } from "react";
import { useTranslations } from "next-intl";
import { EyeIcon, EyeSlashIcon, LockClosedIcon } from "@/frontend/lib/icons";
import { AuthField } from "./AuthControls";

/** A password box with a button that shows or hides the text. */
export function PasswordField({
  label,
  error,
  ...input
}: { label: string; error: string | false } & Omit<
  ComponentProps<"input">,
  "type" | "id" | "placeholder"
>) {
  const t = useTranslations();
  const [visible, setVisible] = useState(false);
  const EyeToggle = visible ? EyeSlashIcon : EyeIcon;
  return (
    <AuthField
      label={label}
      error={error}
      icon={<LockClosedIcon aria-hidden="true" className="size-5" />}
    >
      {(control) => (
        <>
          <input type={visible ? "text" : "password"} {...control} {...input} />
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
  );
}
