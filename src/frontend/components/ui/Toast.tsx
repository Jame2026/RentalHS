import type { ComponentProps } from "react";

export function Toast({ className = "", ...props }: ComponentProps<"div">) {
  return <div role="status" className={`toast ${className}`} {...props} />;
}
