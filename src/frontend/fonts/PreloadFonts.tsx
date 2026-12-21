"use client";

// Decode the inline faces while parsing the head. On soft navigation the
// root fonts are already loaded and React cannot execute an inserted script.
const preload = `if (document.fonts) {
  for (const face of document.fonts) {
    if (face.family.includes("Kantumruy Pro") || face.family.includes("RentalAptos")) {
      face.load().catch(() => {});
    }
  }
}`;

export function PreloadFonts() {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: preload }}
    />
  );
}
