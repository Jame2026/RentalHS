import type { ComponentProps } from "react";

export function DatePicker({
  className = "",
  ...props
}: ComponentProps<"input">) {
  return <input type="date" className={`input ${className}`} {...props} />;
}
