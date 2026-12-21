import { useId, type ReactNode } from "react";

// One numbered part of the form card.
export function RegistrationSection({
  step,
  title,
  description,
  children,
}: {
  step: number;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="grid grid-cols-[minmax(0,1fr)] gap-4 border-t border-base-300 p-4 sm:px-8 sm:py-6"
    >
      <div>
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-7 shrink-0 place-items-center rounded-full bg-tint-primary text-sm font-semibold text-primary-text"
          >
            {step}
          </span>
          <h2 id={id} className="text-lg khmer-safe">
            {title}
          </h2>
        </div>
        {description && (
          <p className="mt-1 text-sm text-secondary-text khmer-safe">
            {description}
          </p>
        )}
      </div>
      {children}
    </section>
  );
}
