/** The two peaks of the logo, in the current text color. */
export function BrandMark({ className }: { className: string }) {
  return (
    <svg
      viewBox="262 312 501 275"
      aria-hidden="true"
      fill="currentColor"
      className={className}
    >
      <path d="M262 554 439 312h42l134 187-43 32-112-156-155 210z" />
      <path d="M466 554 591 392h42l116 149h14v46H567v-46h115l-70-88-103 132z" />
    </svg>
  );
}
