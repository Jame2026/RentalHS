"use client";
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body>
        <main>
          <h1>Something went wrong</h1>
          <p lang="km">មានបញ្ហាកើតឡើង</p>
          <button onClick={reset}>
            Try again · <span lang="km">ព្យាយាមម្ដងទៀត</span>
          </button>
        </main>
      </body>
    </html>
  );
}
