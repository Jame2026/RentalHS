"use client";
import en from "../../messages/en/common.json";
import km from "../../messages/km/common.json";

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
          <h1>{en.unexpected}</h1>
          <p lang="km">{km.unexpected}</p>
          <button onClick={reset}>
            {en.retry} · <span lang="km">{km.retry}</span>
          </button>
        </main>
      </body>
    </html>
  );
}
