import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { getLocale, getTranslations } from "next-intl/server";
import type { Rental } from "@/shared/schemas/room.schema";
import { application } from "../../config/application";
import { aptosStyles } from "@/frontend/fonts/aptos";

// Renders text lines as an A4 PDF. The first line is the heading and the last
// is highlighted. Lines are inserted as text, never as HTML.
export async function renderLines(lines: string[]) {
  const locale = await getLocale();
  const khmer = await readFile(
    "src/frontend/fonts/kantumruy-pro/KantumruyPro-Regular.woff2",
    "base64",
  );
  const fonts =
    locale === "km" ? "Khmer, RentalAptos, Arial" : "RentalAptos, Arial, Khmer";
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<style>
      @font-face{font-family:Khmer; src:url(data:font/woff2;base64,${khmer})}
      ${await aptosStyles(true)}
      body{font:400 18px ${fonts}, sans-serif;color:#173c42;padding:48px;overflow-wrap:anywhere}
      p:first-child{font-size:32px;color:#08776c;border-bottom:2px solid;padding-bottom:24px}
      p:last-child{padding:18px;background:#effaf8}
    </style><body></body>`);
    await page.evaluate(async (items) => {
      for (const line of items) {
        const p = document.createElement("p");
        p.textContent = line;
        document.body.append(p);
      }
      await document.fonts.ready;
    }, lines);
    const pdf = await page.pdf({ format: "A4", printBackground: true });
    return new Uint8Array(pdf);
  } finally {
    await browser.close();
  }
}

export async function renderInvoice(row: Omit<Rental, "id">) {
  const t = await getTranslations();
  const locale = await getLocale();
  const month = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: application.timeZone,
  }).format(new Date());
  return renderLines([
    t("invoice") + " · " + month,
    t("unit") + " — " + row.unit,
    t("tenant") + " — " + row.tenant,
    t("income") + " — $" + row.rent,
  ]);
}
