export function Skeleton({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton rounded-lg bg-base-300/60 ${className}`}
    />
  );
}
