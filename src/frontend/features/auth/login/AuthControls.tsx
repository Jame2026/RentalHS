import { useId, type ReactNode } from "react";
import { ArrowRightIcon, CheckCircleIcon } from "@/frontend/lib/icons";

// Controls shared by the sign-in, sign-up and password forms.
export const authLink =
  "rounded font-semibold text-(--login-primary) hover:underline focus-visible:outline-2 focus-visible:outline-(--login-primary)";

// The label is for screen readers; the placeholder shows the same text.
export function AuthField({
  label,
  error,
  icon,
  children,
}: {
  label: string;
  error: string | false;
  icon: ReactNode;
  children: (control: {
    id: string;
    placeholder: string;
    "aria-invalid": boolean;
    "aria-describedby"?: string;
  }) => ReactNode;
}) {
  const id = useId();
  const errorId = id + "-error";
  return (
    <div>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div
        className={`input h-12 w-full gap-3 rounded-[14px] bg-white/60 px-4 shadow-sm transition hover:border-stone-400 focus-within:border-(--login-primary) focus-within:outline-(--login-primary) ${error ? "border-red-700" : "border-stone-300"}`}
      >
        {icon}
        {children({
          id,
          placeholder: label,
          "aria-invalid": !!error,
          "aria-describedby": error ? errorId : undefined,
        })}
      </div>
      {error && (
        <p id={errorId} className="mt-1 text-sm text-red-700 khmer-safe">
          {error}
        </p>
      )}
    </div>
  );
}

/** The result of a form: a red problem, or a success that replaces the form. */
export function AuthStatus({ text, done }: { text: string; done: boolean }) {
  return (
    <div
      role="status"
      className={`text-center khmer-safe ${done ? "grid gap-3 text-base font-semibold" : "text-sm text-red-700"}`}
    >
      {done && (
        <CheckCircleIcon
          aria-hidden="true"
          className="mx-auto size-12 text-(--login-primary)"
        />
      )}
      {text}
    </div>
  );
}

export function SubmitButton({
  label,
  busy,
  onClick,
}: {
  label: string;
  busy: boolean;
  // Without a form around it.
  onClick?: () => void;
}) {
  return (
    <button
      type={onClick ? "button" : "submit"}
      onClick={onClick}
      disabled={busy}
      className="btn group relative h-12 w-full rounded-[14px] border-0 bg-(--login-primary) text-lg font-bold text-white shadow-md transition hover:brightness-110 disabled:bg-(--login-primary) disabled:text-white disabled:opacity-70"
    >
      {label}
      {busy ? (
        <span className="loading loading-spinner loading-sm absolute right-5" />
      ) : (
        <ArrowRightIcon
          aria-hidden="true"
          className="absolute right-5 size-5 transition-transform group-hover:translate-x-1"
        />
      )}
    </button>
  );
}
