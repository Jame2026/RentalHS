import type { ComponentProps } from "react";

export function FileUpload({
  className = "",
  ...props
}: ComponentProps<"input">) {
  return <input type="file" className={`file-input ${className}`} {...props} />;
}
