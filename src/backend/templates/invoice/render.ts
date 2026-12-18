import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { getLocale, getTranslations } from "next-intl/server";
import type { Rental } from "@/shared/schemas/room.schema";
import { application } from "../../config/application";

export async function renderInvoice(row: Omit<Rental, "id">) {
  const t = await getTranslations();
  const locale = await getLocale();
  const month = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: application.timeZone,
  }).format(new Date());
  const khmer = await readFile(
    "node_modules/@fontsource-variable/kantumruy-pro/files/kantumruy-pro-khmer-wght-normal.woff2",
    "base64",
  );
  const aptos = await readFile(
    "public/fonts/Aptos-Regular.woff2",
    "base64",
  ).catch(() => null);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<style>
      @font-face{font-family:Khmer; src:url(data:font/woff2;base64,${khmer})}
      @font-face{font-family:English; src:local("Aptos")${aptos ? ",url(data:font/woff2;base64," + aptos + ")" : ""}}
      body{font:400 18px English, Khmer, Arial, sans-serif;color:#173c42;padding:48px;overflow-wrap:anywhere}
      p:first-child{font-size:32px;color:#08776c;border-bottom:2px solid;padding-bottom:24px}
      p:last-child{padding:18px;background:#effaf8}
    </style><body></body>`);
    await page.evaluate(
      async (lines) => {
        for (const line of lines) {
          const p = document.createElement("p");
          p.textContent = line;
          document.body.append(p);
        }
        await document.fonts.ready;
      },
      [
        t("invoice") + " · " + month,
        t("unit") + " — " + row.unit,
        t("tenant") + " — " + row.tenant,
        t("income") + " — $" + row.rent,
      ],
    );
    const pdf = await page.pdf({ format: "A4", printBackground: true });
    return new Uint8Array(pdf);
  } finally {
    await browser.close();
  }
}
