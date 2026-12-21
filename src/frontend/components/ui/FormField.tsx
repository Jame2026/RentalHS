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
  error,
  className = "",
  children,
}: {
  label: ReactNode;
  error?: string | false;
  className?: string;
  children: (control: Control) => ReactNode;
}) {
  const id = useId();
  const errorId = id + "-error";
  return (
    <div className={`grid min-w-0 content-start gap-1 ${className}`}>
      <label htmlFor={id} className="text-base khmer-safe">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": !!error,
        "aria-describedby": error ? errorId : undefined,
      })}
      {error && (
        <p id={errorId} className="text-sm text-error-text khmer-safe">
          {error}
        </p>
      )}
    </div>
  );
}
