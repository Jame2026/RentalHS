import { describe, expect, it, vi } from "vitest";
import { invoiceHtml } from "@/backend/templates/invoice/document";
import {
  initialInvoiceSettings,
  invoiceSettingsSchema,
  invoiceTemplateSchema,
  newInvoiceTemplate,
  type InvoiceTemplate,
} from "@/shared/schemas/invoice-settings";

// Keep embedded font files out of these markup tests.
vi.mock("@/backend/templates/invoice/document.styles", () => ({
  invoiceStyles: async () => "",
}));

const monthly = newInvoiceTemplate("monthly", "rent", "Rent");
const alternate = { ...monthly, id: "alternate", isDefault: false };

describe("invoice settings", () => {
  it("starts at version zero with one default for every purpose", () => {
    const { version, templates } = invoiceSettingsSchema.parse(
      initialInvoiceSettings,
    );
    expect(version).toBe(0);
    expect(templates.map((t) => t.purpose).sort()).toEqual([
      "custom",
      "deposit",
      "final",
      "monthly",
      "utilities",
    ]);
    for (const template of templates) {
      expect(template).toMatchObject({
        isDefault: true,
        layout: "classic",
        language: "tenant",
        payment: "property",
        showConversion: true,
        showReadings: true,
        showSignatures: true,
        showThanks: true,
        showContact: true,
      });
    }
  });

  it("allows alternatives and does not require unused purposes", () => {
    const catalog = { version: 1, templates: [alternate, monthly] };
    expect(invoiceSettingsSchema.parse(catalog)).toEqual(catalog);
  });

  it.each([
    ["an empty catalog", { templates: [] }],
    ["a negative version", { version: -1 }],
    [
      "duplicate IDs across purposes",
      { templates: [monthly, { ...monthly, purpose: "final" }] },
    ],
    ["a purpose without a default", { templates: [alternate] }],
    [
      "two defaults for one purpose",
      { templates: [monthly, { ...alternate, isDefault: true }] },
    ],
    [
      "more than 15 templates",
      {
        templates: [
          monthly,
          ...Array.from({ length: 15 }, (_, i) => ({
            ...alternate,
            id: `alt-${i}`,
          })),
        ],
      },
    ],
  ] as const)("rejects %s", (_, changes) => {
    expect(
      invoiceSettingsSchema.safeParse({ ...initialInvoiceSettings, ...changes })
        .success,
    ).toBe(false);
  });

  it.each([
    ["invalid ID", { id: "bad/id" }],
    ["blank name", { name: "   " }],
    ["unknown purpose", { purpose: "refund" }],
    ["unknown layout", { layout: "wide" }],
    ["oversized title", { title: "x".repeat(121) }],
    ["remote logo", { logo: "https://example.org/logo.png" }],
    ["SVG QR image", { qr: "data:image/svg+xml;base64,AAAA" }],
    ["unexpected field", { html: "<b>custom</b>" }],
  ] as const)("rejects a template with %s", (_, changes) => {
    expect(
      invoiceTemplateSchema.safeParse({ ...monthly, ...changes }).success,
    ).toBe(false);
  });
});

const invoice: Parameters<typeof invoiceHtml>[0] = {
  id: "invoice",
  number: "INV-01",
  tenant: "Dara",
  tenantKm: "ដារ៉ា",
  tenantPhone: "012345678",
  property: "House",
  propertyKm: "ផ្ទះ",
  address: "River Road",
  contact: "Front desk",
  room: "A1",
  period: "2026-01",
  issueDate: "2026-01-01",
  dueDate: "2026-01-10",
  language: "en",
  state: "unpaid",
  currency: "USD",
  exchangeRate: "4000",
  totalMinor: "200",
  paidMinor: "50",
  dueMinor: "150",
  lines: [
    {
      id: "water",
      kind: "water",
      description: "Water",
      quantity: "4",
      unit: "m3",
      readings: [{ previous: "10", current: "14" }],
      unitPrice: "2000",
      sourceCurrency: "KHR",
      sourceMinor: "8000",
      amountMinor: "200",
    },
  ],
  payments: [],
  canPay: true,
};

function render(
  changes: Partial<InvoiceTemplate>,
  language = invoice.language,
) {
  return invoiceHtml(
    { ...invoice, language, template: { ...monthly, ...changes } },
    null,
  );
}

describe("invoiceHtml template settings", () => {
  const sections = [
    ["showContact", ["Front desk", "012345678"]],
    ["showReadings", ["10 → 14 = 4 m³"]],
    ["showConversion", ["<small>$2.00</small>", "6,000៛", "$1 = 4,000៛"]],
    ["showSignatures", ["Landlord"]],
    ["showThanks", ["Thank you!"]],
  ] as const;

  it.each(sections)("disabling %s hides only its details", async (flag) => {
    const html = await render({ [flag]: false });
    for (const [section, details] of sections) {
      for (const text of details) {
        if (section === flag) expect(html).not.toContain(text);
        else expect(html).toContain(text);
      }
    }
    expect(html).toContain("River Road");
    expect(html).toContain("<td>4 m³</td>");
    expect(html).toContain("<b>8,000៛</b>");
    expect(html).toContain("<strong>$1.50</strong>");
  });

  it("keeps both titles but omits amounts, status and sample data in a blank template", async () => {
    const html = await invoiceHtml(
      {
        ...invoice,
        state: "template",
        language: "both",
        template: { ...monthly, title: "Rent", titleKm: "ថ្លៃជួល" },
        number: "",
        tenant: "",
        tenantKm: "",
        tenantPhone: "",
        room: "",
        period: null,
        issueDate: "",
        dueDate: "",
        exchangeRate: null,
      },
      null,
    );

    expect(html).toContain('<h1>ថ្លៃជួល<small lang="en">Rent</small></h1>');
    expect(html).toContain("<strong>—</strong>");
    expect(html).toContain('<b class="status"></b>');
    expect(html).not.toMatch(
      /[$៛]|INV-01|Dara|ដារ៉ា|012345678|A1|Water|10 → 14/,
    );
  });

  it("omits the footer when both signatures and thanks are hidden", async () => {
    const html = await render({ showSignatures: false, showThanks: false });
    expect(html).not.toContain("<footer>");
  });

  it("escapes bilingual business names, custom titles and thanks", async () => {
    const html = await render(
      {
        business: "A & B",
        businessKm: "ផ្ទះ <១>",
        title: 'Rent "A"',
        titleKm: "ថ្លៃ <ជួល>",
        thanks: "Thanks <all>",
        thanksKm: "អរគុណ & ជំរាបលា",
      },
      "both",
    );
    expect(html).toContain("<strong>A &amp; B / ផ្ទះ &lt;១&gt;</strong>");
    expect(html).toContain(
      '<h1>ថ្លៃ &lt;ជួល&gt;<small lang="en">Rent &quot;A&quot;</small></h1>',
    );
    expect(html).toContain("Thanks &lt;all&gt; / អរគុណ &amp; ជំរាបលា");
  });

  it.each(["classic", "compact", "minimal"] as const)(
    "applies the %s layout to the document root",
    async (layout) => {
      const html = await render({ layout });
      expect(html).toContain(`<html lang="en" class="${layout}">`);
    },
  );

  it("uses the final checkout heading when no custom title is set", async () => {
    const html = await render({ purpose: "final" }, "both");
    expect(html).toContain(
      '<h1>វិក្កយបត្របិទបញ្ជី<small lang="en">FINAL CHECKOUT INVOICE</small></h1>',
    );
  });
});
