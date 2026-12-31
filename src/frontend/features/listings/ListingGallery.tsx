"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Props = {
  images: readonly string[];
  title: string;
  locale: string;
};

const arrow =
  "absolute top-1/2 z-10 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-xl text-[#0B1A2E] shadow hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

// A photo mosaic like a shop page: one large photo and up to four small ones.
// Any photo opens a full-screen viewer for every picture of the room.
export function ListingGallery({ images, title, locale }: Props) {
  const km = locale === "km";
  const dialog = useRef<HTMLDialogElement>(null);
  const [current, setCurrent] = useState(0);
  const total = images.length;

  const open = useCallback((index: number) => {
    setCurrent(index);
    dialog.current?.showModal();
  }, []);
  const step = useCallback(
    (by: number) => setCurrent((value) => (value + by + total) % total),
    [total],
  );

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    function onKey(event: KeyboardEvent) {
      if (!node?.open) return;
      if (event.key === "ArrowRight") step(1);
      if (event.key === "ArrowLeft") step(-1);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step]);

  if (total === 0) {
    return (
      <div className="flex aspect-[16/7] items-center justify-center rounded-xl bg-base-200 text-sm text-secondary-text">
        {km ? "គ្មានរូបភាព" : "No photo"}
      </div>
    );
  }

  const thumbs = images.slice(1, 5);
  const hidden = total - 5;
  const allLabel = km ? `រូបភាព ${total}` : `${total} photos`;

  return (
    <>
      <div
        className={`grid gap-1.5 overflow-hidden rounded-xl ${
          total > 1
            ? "aspect-[16/9] grid-cols-2 grid-rows-2 sm:aspect-[16/7] sm:grid-cols-4"
            : "aspect-[16/9]"
        }`}
      >
        <button
          type="button"
          onClick={() => open(0)}
          aria-label={`${title} · ${km ? "មើលរូបភាព" : "view photos"}`}
          className={`relative overflow-hidden bg-base-200 ${
            total > 1 ? "col-span-2 row-span-2" : ""
          }`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- Owner uploaded room photo */}
          <img
            src={images[0]}
            alt={title}
            className="h-full w-full object-cover transition-transform hover:scale-[1.02]"
          />
          <span className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-sm font-medium text-white">
            {allLabel}
          </span>
        </button>
        {thumbs.map((src, index) => (
          <button
            key={src}
            type="button"
            onClick={() => open(index + 1)}
            aria-label={`${km ? "រូបភាព" : "Photo"} ${index + 2}`}
            className="relative hidden overflow-hidden bg-base-200 sm:block"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- Owner uploaded room photo */}
            <img
              src={src}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition-transform hover:scale-[1.04]"
            />
            {index === thumbs.length - 1 && hidden > 0 && (
              <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-xl font-semibold text-white">
                +{hidden}
              </span>
            )}
          </button>
        ))}
      </div>

      <dialog
        ref={dialog}
        aria-label={title}
        className="m-0 h-full max-h-none w-full max-w-none bg-black/95 p-0 backdrop:bg-black"
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="relative flex h-full w-full items-center justify-center">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            aria-label={km ? "បិទ" : "Close"}
            className="absolute top-4 right-4 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/90 text-xl text-[#0B1A2E] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            ×
          </button>
          {total > 1 && (
            <>
              <button
                type="button"
                onClick={() => step(-1)}
                aria-label={km ? "រូបមុន" : "Previous photo"}
                className={`${arrow} left-4`}
              >
                ‹
              </button>
              <button
                type="button"
                onClick={() => step(1)}
                aria-label={km ? "រូបបន្ទាប់" : "Next photo"}
                className={`${arrow} right-4`}
              >
                ›
              </button>
            </>
          )}
          {/* eslint-disable-next-line @next/next/no-img-element -- Owner uploaded room photo */}
          <img
            src={images[current]}
            alt={`${title} · ${current + 1}`}
            className="max-h-[88vh] max-w-[94vw] object-contain"
          />
          <p
            aria-live="polite"
            className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-sm text-white"
          >
            {current + 1} / {total}
          </p>
        </div>
      </dialog>
    </>
  );
}
