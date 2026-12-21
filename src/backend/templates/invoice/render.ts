import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { getLocale, getTranslations } from "../../lib/translations";
import type { Rental } from "@/shared/schemas/room.schema";
import { formatLedgerMoney } from "@/shared/utils/ledger-text";
import { application } from "../../config/application";
import { aptosStyles } from "@/frontend/fonts/aptos";

// How to pay, printed under the total. The image is a data address.
export type PaymentBlock = {
  title: string;
  lines: string[];
  image: string | null;
};

// Renders text lines as an A4 PDF. The first line is the heading and the last
// is highlighted. Lines are inserted as text, never as HTML.
export async function renderLines(
  lines: string[],
  payment: PaymentBlock | null = null,
) {
  const locale = getLocale();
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
      p.total{padding:18px;background:#effaf8}
      section{margin-top:28px;border:1px solid #b9d5d1;border-radius:8px;padding:8px 18px 18px;break-inside:avoid;font-size:15px}
      section p{font-size:15px;margin:8px 0;white-space:pre-line;color:#173c42;border:0;padding:0}
      section p:first-child{font-size:17px;font-weight:600}
      img{display:block;max-width:180px;max-height:220px;margin-top:12px}
    </style><body></body>`);
    await page.evaluate(
      async ([items, payment]) => {
        // Keep this browser callback self-contained when tsx transpiles it.
        for (const [index, line] of items.entries()) {
          const p = document.createElement("p");
          p.textContent = line;
          if (index === items.length - 1) p.className = "total";
          document.body.append(p);
        }
        if (payment) {
          const section = document.createElement("section");
          document.body.append(section);
          for (const line of [payment.title, ...payment.lines]) {
            const p = document.createElement("p");
            p.textContent = line;
            section.append(p);
          }
          if (payment.image) {
            const image = new Image();
            image.src = payment.image;
            section.append(image);
            await image.decode().catch(() => image.remove());
          }
        }
        await document.fonts.ready;
      },
      [lines, payment] as const,
    );
    const pdf = await page.pdf({ format: "A4", printBackground: true });
    return new Uint8Array(pdf);
  } finally {
    await browser.close();
  }
}

export async function renderInvoice(
  row: Pick<Rental, "unit" | "tenant" | "rentMinor" | "currency">,
) {
  const t = await getTranslations();
  const locale = getLocale();
  const month = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: application.timeZone,
  }).format(new Date());
  return renderLines([
    t("invoice") + " · " + month,
    t("unit") + " — " + row.unit,
    t("tenant") + " — " + row.tenant,
    t("income") + " — " + formatLedgerMoney(row.rentMinor, row.currency),
  ]);
}
