import { z } from "zod";

export const purposes = [
  "monthly",
  "final",
  "deposit",
  "utilities",
  "custom",
] as const;
export type InvoicePurpose = (typeof purposes)[number];
export const invoiceTitles: Record<InvoicePurpose, [string, string]> = {
  monthly: ["MONTHLY RENTAL INVOICE", "វិក្កយបត្រថ្លៃជួលផ្ទះ"],
  final: ["FINAL CHECKOUT INVOICE", "វិក្កយបត្របិទបញ្ជី"],
  deposit: ["SECURITY DEPOSIT INVOICE", "វិក្កយបត្រប្រាក់កក់"],
  utilities: ["UTILITY INVOICE", "វិក្កយបត្រថ្លៃទឹកភ្លើង"],
  custom: ["INVOICE", "វិក្កយបត្រ"],
};
const image = z
  .string()
  .max(350000)
  .regex(/^(?:data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2})?$/);
const label = z.string().trim().max(120);
export const invoiceTemplateSchema = z.strictObject({
  id: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/),
  name: z.string().trim().min(1).max(64),
  purpose: z.enum(purposes),
  isDefault: z.boolean(),
  layout: z.enum(["classic", "classic-blue", "traditional", "compact", "minimal"]),
  language: z.enum(["tenant", "en", "km", "both"]),
  business: label,
  businessKm: label,
  address: z.string().trim().max(250),
  contact: label,
  title: label,
  titleKm: label,
  logo: image,
  payment: z.enum(["property", "custom", "none"]),
  bankName: label,
  accountName: label,
  accountNumber: label,
  qr: image,
  paymentNote: z.string().trim().max(400),
  notes: z.string().trim().max(400),
  thanks: label,
  thanksKm: label,
  showConversion: z.boolean(),
  showReadings: z.boolean(),
  showSignatures: z.boolean(),
  showThanks: z.boolean(),
  showContact: z.boolean(),
});
export type InvoiceTemplate = z.infer<typeof invoiceTemplateSchema>;
export const invoiceSettingsSchema = z
  .strictObject({
    version: z.number().int().nonnegative().max(2147483646),
    templates: z.array(invoiceTemplateSchema).min(1).max(15),
  })
  .refine(({ templates }) => {
    if (new Set(templates.map((t) => t.id)).size !== templates.length)
      return false;
    return purposes.every((purpose) => {
      const group = templates.filter((t) => t.purpose === purpose);
      return !group.length || group.filter((t) => t.isDefault).length === 1;
    });
  });
export type InvoiceSettings = z.infer<typeof invoiceSettingsSchema>;
export function newInvoiceTemplate(
  purpose: InvoicePurpose,
  id: string,
  name: string,
): InvoiceTemplate {
  return {
    id,
    name,
    purpose,
    isDefault: true,
    layout: "classic",
    language: "tenant",
    business: "",
    businessKm: "",
    address: "",
    contact: "",
    title: "",
    titleKm: "",
    logo: "",
    payment: "property",
    bankName: "",
    accountName: "",
    accountNumber: "",
    qr: "",
    paymentNote: "",
    notes: "",
    thanks: "",
    thanksKm: "",
    showConversion: true,
    showReadings: true,
    showSignatures: true,
    showThanks: true,
    showContact: true,
  };
}
export const initialInvoiceSettings: InvoiceSettings = {
  version: 0,
  templates: purposes.map((purpose) =>
    newInvoiceTemplate(purpose, purpose, invoiceTitles[purpose][0]),
  ),
};
