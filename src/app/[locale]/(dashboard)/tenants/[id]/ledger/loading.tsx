export default function Loading() {
  return (
    <div className="grid gap-5" aria-busy="true">
      <span className="skeleton h-12 w-72" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((index) => (
          <span key={index} className="skeleton h-24" />
        ))}
      </div>
      <span className="skeleton h-96" />
    </div>
  );
}
