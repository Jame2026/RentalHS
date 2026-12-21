import { expect, test } from "../setup/browser";

declare global {
  interface Window {
    fontSamples: Map<string, Set<string>>;
  }
}

for (const locale of ["km", "en"]) {
  test(`${locale} dashboard text stays stable during a cold refresh`, async ({
    page,
  }) => {
    // Routing disables the browser cache. Expose late font swaps on fast hosts.
    await page.route("**/*.woff2*", async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 750));
      await route.continue();
    });
    await page.addInitScript(() => {
      const samples = new Map<string, Set<string>>();
      window.fontSamples = samples;
      function sample() {
        for (const selector of [
          "aside nav a span",
          "main h1",
          "main h1 + p",
          "main button",
          "main a.panel .tabular-nums",
        ]) {
          const element = document.querySelector(selector);
          if (!element?.getClientRects().length) continue;
          const range = document.createRange();
          range.selectNodeContents(element);
          const { width, height } = range.getBoundingClientRect();
          if (!width) continue;
          const values = samples.get(selector) ?? new Set<string>();
          values.add(
            [width, height, getComputedStyle(element).fontWeight].join("/"),
          );
          samples.set(selector, values);
        }
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
    await page.goto(`/${locale}/dashboard`);
    for (let i = 0; i < 2; i++) {
      await page.reload();
      await page.locator("main h1").waitFor();
      const { measurements, weights } = await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const { fontSamples } = window;
        return {
          measurements: Object.fromEntries(
            [...fontSamples].map(([key, values]) => [key, [...values]]),
          ),
          weights: [...document.fonts]
            .filter(
              (face) =>
                face.family.includes("Kantumruy Pro") &&
                face.status === "loaded",
            )
            .map((face) => face.weight)
            .sort(),
        };
      });
      if (locale === "km") expect(weights).toEqual(["400", "600"]);
      expect(measurements["main h1"]).toHaveLength(1);
      expect(measurements["main a.panel .tabular-nums"]).toHaveLength(1);
      for (const [selector, values] of Object.entries(measurements)) {
        expect(values, selector).toHaveLength(1);
      }
    }
  });
}
