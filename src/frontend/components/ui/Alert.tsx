import type { ComponentProps } from "react";

const tones = {
  error: "alert-error",
  success: "alert-success",
  warning: "alert-warning",
  info: "alert-info",
} as const;

// Errors interrupt screen readers; success and info are announced politely.
export function Alert({
  className = "",
  tone = "error",
  ...props
}: ComponentProps<"div"> & { tone?: keyof typeof tones }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`alert alert-soft ${tones[tone]} ${className}`}
      {...props}
    />
  );
}
