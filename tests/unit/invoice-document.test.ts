import { beforeEach, describe, expect, it, vi } from "vitest";
import { invoiceHtml, invoicePdf } from "@/backend/templates/invoice/document";
import type { InvoiceLine } from "@/shared/types/invoice.types";

const browser = vi.hoisted(() => {
  const page = { setContent: vi.fn(), evaluate: vi.fn(), pdf: vi.fn() };
  return { page, newPage: async () => page, close: vi.fn() };
});
vi.mock("playwright", () => ({ chromium: { launch: async () => browser } }));

const rent: InvoiceLine = {
  id: "rent",
  kind: "rent",
  description: "Rent",
  quantity: "1",
  unit: "month",
  readings: [],
  unitPrice: "100",
  sourceCurrency: "USD",
  sourceMinor: "10000",
  amountMinor: "10000",
};
const invoice: Parameters<typeof invoiceHtml>[0] = {
  id: "inv",
  number: "INV-01",
  tenant: "Dara",
  tenantKm: "ដារ៉ា",
  property: "House",
  propertyKm: "ផ្ទះ",
  address: "",
  room: "A1",
  period: "2026-01",
  issueDate: "2026-01-01",
  dueDate: "2026-01-10",
  language: "en",
  state: "unpaid",
  currency: "USD",
  exchangeRate: null,
  totalMinor: "10000",
  paidMinor: "0",
  dueMinor: "10000",
  lines: [rent],
  payments: [],
  canPay: true,
};

// Exclude embedded font data from assertion failures.
async function body(...args: Parameters<typeof invoiceHtml>) {
  return (await invoiceHtml(...args)).split("<body>")[1];
}

describe("invoiceHtml", () => {
  it("keeps source prices but uses signed invoice amounts for adjustments and settlement", async () => {
    const charge: InvoiceLine = {
      ...rent,
      id: "charge",
      kind: "charge",
      description: "Parking",
      unit: "",
      unitPrice: "20000",
      sourceCurrency: "KHR",
      sourceMinor: "20000",
      amountMinor: "500",
    };
    const html = await body(
      {
        ...invoice,
        state: "partial",
        exchangeRate: "4000.00",
        lines: [
          rent,
          charge,
          {
            ...charge,
            id: "discount",
            kind: "discount",
            description: "Discount",
            unitPrice: "8000",
            sourceMinor: "8000",
            amountMinor: "-200",
          },
        ],
        totalMinor: "10300",
        paidMinor: "3250",
        advanceMinor: "1000",
        dueMinor: "7050",
      },
      null,
    );
    expect(html).toContain(
      "<td>20,000៛</td><td><b>20,000៛</b><small>$5.00</small>",
    );
    expect(html).toContain("<b>-8,000៛</b><small>-$2.00</small>");
    for (const [label, amount] of Object.entries({
      Subtotal: "$100.00",
      "Additional charges": "$5.00",
      Discounts: "-$2.00",
      "Invoice total": "$103.00",
      "Advance applied": "$10.00",
      "Payments received": "$22.50",
    }))
      expect(html).toContain(`<span>${label}</span><span>${amount}</span>`);
    expect(html).toContain("<strong>$70.50</strong>282,000៛");
    expect(html).toContain("$1 = 4,000៛");
  });

  it("prints each meter delta and converts the remaining riel balance back to USD", async () => {
    const html = await body(
      {
        ...invoice,
        currency: "KHR",
        exchangeRate: "4000",
        totalMinor: "8000",
        dueMinor: "8000",
        lines: [
          {
            ...rent,
            kind: "water",
            description: "Water",
            unit: "m3",
            quantity: "4.00",
            readings: [
              { previous: "1000.10", current: "1001.35" },
              { previous: "0", current: "2.75" },
            ],
            unitPrice: "0.5",
            sourceMinor: "200",
            amountMinor: "8000",
          },
        ],
      },
      null,
    );
    expect(html).toContain("1,000.1 → 1,001.35 = 1.25 m³");
    expect(html).toContain("0 → 2.75 = 2.75 m³");
    expect(html).toContain(
      "<td>4 m³</td><td>$0.50</td><td><b>$2.00</b><small>8,000៛</small>",
    );
    expect(html).toContain("<strong>8,000៛</strong>$2.00");
  });

  it.each([
    ["draft", "Draft"],
    ["unpaid", "Unpaid"],
    ["partial", "Partial"],
    ["overdue", "Overdue"],
    ["paid", "Paid"],
    ["voided", "Voided"],
  ] as const)("labels %s in English", async (state, label) => {
    const html = await body({ ...invoice, state }, null);
    expect(html).toContain(`<b class="status">${label}</b>`);
    expect(html).not.toContain("ថ្លៃជួល");
  });

  it("stacks Khmer above English and pairs names and status only in bilingual mode", async () => {
    const both = await body({ ...invoice, language: "both" }, null);
    expect(both).toContain('ថ្លៃជួល<small lang="en">Rent</small>');
    expect(both).toContain("Unpaid / មិនទាន់បង់");
    expect(both).toContain("Dara / ដារ៉ា");
    expect(both).toContain("House / ផ្ទះ");
    const km = await body({ ...invoice, language: "km" }, null);
    expect(km).toContain("<b>ថ្លៃជួល</b>");
    expect(km).toContain("<dd>ដារ៉ា</dd>");
    expect(km).not.toMatch(/Rent|Dara|Unpaid/);
  });

  it("omits absent payment instructions, notes, contact details and conversion", async () => {
    const html = await body(invoice, null);
    expect(html).toMatch(/<aside>\s*<\/aside>/);
    expect(html).not.toMatch(/<img|Phone:|Floor:|class="rate"|៛/);
    expect(html).toContain("<td><b>$100.00</b></td>");
  });

  it("escapes optional text and embeds only data images", async () => {
    const image = "data:image/png;base64,AAAA";
    const html = await body(
      {
        ...invoice,
        logo: image,
        notes: "<script>alert(1)</script>",
        tenantPhone: "1 & 2",
        floor: "<G>",
        tenant: 'A "B"',
        lines: [{ ...rent, kind: "fee", description: "A & B" }],
      },
      { title: "Pay <here>", lines: ["O'Brien & Co"], image },
    );
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).toContain("Phone: 1 &amp; 2");
    expect(html).toContain("Floor: &lt;G&gt;");
    expect(html).toContain("A &quot;B&quot;");
    expect(html).toContain("<small>A &amp; B</small>");
    expect(html).toContain("Pay &lt;here&gt;");
    expect(html).toContain("O&#39;Brien &amp; Co");
    expect(html).toContain(`<img src="${image}" alt="">`);
    expect(html).toContain(`<img src="${image}" alt="KHQR">`);
    const unsafe = await body(
      { ...invoice, logo: "https://example.org/logo" },
      { title: "Pay", lines: [], image: "data:text/html,unsafe" },
    );
    expect(unsafe).not.toContain("<img");
  });
});

describe("invoicePdf", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("prints the invoice on A4 with backgrounds and returns the browser bytes", async () => {
    browser.page.pdf.mockResolvedValueOnce(Buffer.from("%PDF-test"));
    const bytes = await invoicePdf(invoice, null);
    expect(browser.page.setContent).toHaveBeenCalledWith(
      expect.stringContaining("INV-01"),
      { waitUntil: "load" },
    );
    expect(browser.page.pdf).toHaveBeenCalledWith({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
    });
    expect(bytes).toEqual(new TextEncoder().encode("%PDF-test"));
    expect(browser.close).toHaveBeenCalledTimes(1);
  });

  it("closes Chromium and propagates print failures", async () => {
    browser.page.pdf.mockRejectedValueOnce(new Error("print failed"));
    await expect(invoicePdf(invoice, null)).rejects.toThrow("print failed");
    expect(browser.close).toHaveBeenCalledTimes(1);
  });
});

describe("traditional invoiceHtml", () => {
  it("renders the traditional Cambodian double-border invoice with meter readings, mixed currency and fonts", async () => {
    const html = await invoiceHtml(
      {
        ...invoice,
        language: "both",
        exchangeRate: "4000",
        contractNumber: "RC-2026-0001",
        floor: "2",
        tenantPhone: "012 345 678",
        advanceMinor: "1000",
        paidMinor: "3000",
        totalMinor: "10500",
        dueMinor: "7500",
        notes: "Please pay before the 10th.",
        template: {
          id: "trad-1",
          name: "Traditional Monthly",
          purpose: "monthly",
          isDefault: true,
          layout: "traditional",
          language: "both",
          business: "SUMMIT RENTALS",
          businessKm: "",
          address: "Phnom Penh",
          contact: "012 000 000",
          title: "",
          titleKm: "",
          logo: "",
          payment: "custom",
          bankName: "ABA",
          accountName: "Summit",
          accountNumber: "000 111 222",
          qr: "",
          paymentNote: "Scan to pay",
          notes: "Please pay before the 10th.",
          thanks: "",
          thanksKm: "",
          showConversion: true,
          showReadings: true,
          showSignatures: true,
          showThanks: true,
          showContact: true,
        },
        lines: [
          rent,
          {
            ...rent,
            id: "elec",
            kind: "electricity",
            description: "Electricity",
            unit: "kWh",
            quantity: "66",
            unitPrice: "550",
            sourceCurrency: "KHR",
            sourceMinor: "36300",
            amountMinor: "908",
            readings: [{ previous: "100", current: "166" }],
          },
          {
            ...rent,
            id: "disc",
            kind: "discount",
            description: "Discount",
            unit: "",
            unitPrice: "500",
            sourceCurrency: "USD",
            sourceMinor: "500",
            amountMinor: "-500",
          },
        ],
      },
      { title: "Payment details", lines: ["ABA — 000 111 222"], image: null },
    );
    expect(html).toContain('class="traditional"');
    expect(html).toContain("font-family:'Noto Serif Khmer'");
    expect(html).toContain("font-family:'Noto Sans Khmer'");
    expect(html).toContain("--ink:#543D29");
    expect(html).toContain("--beige:#F8F4EC");
    expect(html).toContain("--line:#C8B797");
    expect(html).toContain("វិក្កយបត្រថ្លៃជួលផ្ទះ");
    expect(html).toContain("MONTHLY RENTAL INVOICE");
    expect(html).toContain("RC-2026-0001");
    expect(html).toContain("012 345 678");
    expect(html).toContain("<div>100</div>");
    expect(html).toContain("<div>166</div>");
    expect(html).toContain("$75.00");
    expect(html).toContain("300,000៛");
    expect(html).toContain("1 USD = 4,000 KHR");
    expect(html).toContain("Official stamp");
    expect(html).toContain("ត្រាផ្លូវការ");
  });
});
