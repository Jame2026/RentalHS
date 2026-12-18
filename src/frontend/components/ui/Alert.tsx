import type { ComponentProps } from "react";

export function Alert({ className = "", ...props }: ComponentProps<"div">) {
  return (
    <div role="alert" className={`alert alert-error ${className}`} {...props} />
  );
}
