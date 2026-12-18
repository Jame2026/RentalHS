export function Loading({ label }: { label: string }) {
  return (
    <span
      role="status"
      className="loading loading-spinner"
      aria-label={label}
    />
  );
}
