import { useId, type ReactNode } from "react";

type Control = {
  id: string;
  "aria-invalid": boolean;
  "aria-describedby"?: string;
};

// Pairs a visible label with its control and an inline error. Spread the
// received props on the control so screen readers announce the error with it.
export function FormField({
  label,
  hint,
  error,
  className = "",
  children,
}: {
  label: ReactNode;
  hint?: string;
  error?: string | false;
  className?: string;
  children: (control: Control) => ReactNode;
}) {
  const id = useId();
  const errorId = id + "-error";
  const hintId = id + "-hint";
  const describedBy = [error && errorId, hint && hintId]
    .filter(Boolean)
    .join(" ");
  return (
    <div className={`grid min-w-0 content-start gap-1 ${className}`}>
      <label htmlFor={id} className="text-base khmer-safe">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": !!error,
        "aria-describedby": describedBy || undefined,
      })}
      {hint && (
        <p id={hintId} className="text-sm text-secondary-text khmer-safe">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-error-text khmer-safe">
          {error}
        </p>
      )}
    </div>
  );
}
