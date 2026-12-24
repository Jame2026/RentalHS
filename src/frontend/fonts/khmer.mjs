import { readFileSync } from "node:fs";
import plugin from "tailwindcss/plugin";

// Bundle both faces in the render-blocking root CSS. The browser can lay out
// Khmer before hydration without waiting for a second round of requests.
export default plugin(({ addBase }) => {
  const inter = readFileSync(
    new URL("./inter/Inter-Latin.woff2", import.meta.url),
    "base64",
  );
  addBase({
    "@font-face": {
      fontFamily: '"Inter"',
      fontWeight: "100 900",
      fontDisplay: "block",
      src: `url(data:font/woff2;base64,${inter}) format("woff2")`,
    },
  });
  for (const [weight, name] of [
    [400, "Regular"],
    [600, "SemiBold"],
  ]) {
    const file = new URL(
      `./kantumruy-pro/KantumruyPro-${name}.woff2`,
      import.meta.url,
    );
    const data = readFileSync(file, "base64");
    addBase({
      "@font-face": {
        fontFamily: '"Kantumruy Pro"',
        fontWeight: String(weight),
        fontDisplay: "block",
        src: `url(data:font/woff2;base64,${data}) format("woff2")`,
      },
    });
  }
});
