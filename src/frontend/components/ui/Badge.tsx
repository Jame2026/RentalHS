import type { ComponentProps } from "react";

export type BadgeTone =
  "success" | "warning" | "error" | "info" | "occupied" | "neutral";
const tones: Record<BadgeTone, string> = {
  success: "bg-tint-success text-success-text",
  warning: "bg-tint-warning text-warning-text",
  error: "bg-tint-error text-error-text",
  info: "bg-tint-primary text-primary-text",
  occupied: "bg-tint-info text-info-text",
  neutral: "bg-base-200 text-secondary-text",
};

// An outlined pill in the text's own color.
export const pill =
  "badge badge-sm rounded-full border-current/30 font-semibold";

// Status badges always carry text, so color is never the only signal.
export function Badge({
  className = "",
  tone,
  ...props
}: ComponentProps<"span"> & { tone?: BadgeTone }) {
  const style = tone ? `${pill} ${tones[tone]}` : "badge badge-sm";
  return <span className={`${style} ${className}`} {...props} />;
}
