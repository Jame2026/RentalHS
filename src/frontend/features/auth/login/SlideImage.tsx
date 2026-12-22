"use client";
import { useState } from "react";
import { fallbackSlideImage } from "@/shared/schemas/login-page.schema";

/** A slide's picture, or the fallback when it cannot be loaded. */
export function SlideImage({
  src,
  className,
  style,
}: {
  src: string;
  className: string;
  style?: React.CSSProperties;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    // Any https address is allowed, which next/image would need to know early.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      // The picture can fail before React attaches onError.
      ref={(image) => {
        if (image?.complete && !image.naturalWidth) setFailed(src);
      }}
      src={failed === src ? fallbackSlideImage : src}
      alt=""
      draggable={false}
      referrerPolicy="no-referrer"
      onError={() => setFailed(src)}
      className={className}
      style={style}
    />
  );
}
