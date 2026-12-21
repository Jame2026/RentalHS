import type { ComponentProps } from "react";

export type BadgeTone = "success" | "warning" | "error" | "info" | "neutral";
const tones: Record<BadgeTone, string> = {
  success: "bg-tint-success text-success-text",
  warning: "bg-tint-warning text-warning-text",
  error: "bg-tint-error text-error-text",
  info: "bg-tint-primary text-primary-text",
  neutral: "bg-base-200 text-secondary-text",
};

// Status badges always carry text, so color is never the only signal.
export function Badge({
  className = "",
  tone,
  ...props
}: ComponentProps<"span"> & { tone?: BadgeTone }) {
  const color = tone ? `border-0 font-semibold ${tones[tone]}` : "";
  return <span className={`badge badge-sm ${color} ${className}`} {...props} />;
}
