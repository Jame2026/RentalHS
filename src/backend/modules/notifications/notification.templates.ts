import type { NotificationType } from "@/shared/schemas/notification-log.schema";

export type NotificationTemplateLanguage = "en" | "km";

export type NotificationTemplateData = {
  tenantName: string;
  roomUnit?: string | null;
  amount?: string | null;
  dueDate?: string | null;
  endDate?: string | null;
  receiptNumber?: string | null;
  invoiceNumber?: string | null;
};

/**
 * Resolves a tenant's language preference to "en" or "km".
 * Defaults to Khmer ("km") when unset or "both".
 */
export function resolveNotificationLanguage(
  tenantLanguage?: string | null,
): NotificationTemplateLanguage {
  return tenantLanguage === "en" ? "en" : "km";
}

/**
 * Renders a concise notification message containing only essential billing or
 * contract details (never ID numbers or bank account details).
 */
export function renderNotificationMessage(
  type: NotificationType,
  language: NotificationTemplateLanguage,
  data: NotificationTemplateData,
): string {
  const name = data.tenantName.trim();
  const room = data.roomUnit?.trim();
  const roomEn = room ? ` for room ${room}` : "";
  const roomKm = room ? ` សម្រាប់បន្ទប់ ${room}` : "";
  const amount = data.amount?.trim() || "";
  const dueDate = data.dueDate?.trim() || "";
  const endDate = data.endDate?.trim() || "";
  const receipt = data.receiptNumber?.trim() || "";
  const invoice = data.invoiceNumber?.trim() || "";

  if (language === "en") {
    switch (type) {
      case "invoice_issued":
        return `Hello ${name}, your invoice${invoice ? ` ${invoice}` : ""}${roomEn}${amount ? ` of ${amount}` : ""} has been issued${dueDate ? `. Due date: ${dueDate}.` : "."}`;
      case "payment_reminder":
        return `Hello ${name}, this is a reminder that ${amount || "your balance"}${roomEn}${dueDate ? ` is due on ${dueDate}` : " is due soon"}. Please pay on time.`;
      case "overdue_notice":
        return `Hello ${name}, ${amount || "your balance"}${roomEn}${dueDate ? ` was due on ${dueDate}` : ""} and is overdue. Please pay or contact us.`;
      case "payment_received":
        return `Hello ${name}, we received your payment${amount ? ` of ${amount}` : ""}${roomEn}.${receipt ? ` Receipt: ${receipt}.` : ""} Thank you.`;
      case "contract_ending":
        return `Hello ${name}, your rental contract${roomEn} is ending${endDate ? ` on ${endDate}` : " soon"}. Please contact us about renewal or move-out.`;
    }
  }

  switch (type) {
    case "invoice_issued":
      return `សួស្តី ${name} វិក្កយបត្រ${invoice ? ` ${invoice}` : ""}${roomKm}${amount ? ` ចំនួន ${amount}` : ""} ត្រូវបានចេញហើយ${dueDate ? `។ ថ្ងៃផុតកំណត់៖ ${dueDate}។` : "។"}`;
    case "payment_reminder":
      return `សួស្តី ${name} សូមរំលឹកថា ទឹកប្រាក់${amount ? ` ${amount}` : ""}${roomKm}${dueDate ? ` ត្រូវបង់ត្រឹមថ្ងៃទី ${dueDate}` : " ជិតដល់ថ្ងៃកំណត់បង់ប្រាក់"}។ សូមបង់ទាន់ពេល។`;
    case "overdue_notice":
      return `សួស្តី ${name} ទឹកប្រាក់${amount ? ` ${amount}` : ""}${roomKm}${dueDate ? ` ដែលត្រូវបង់ថ្ងៃទី ${dueDate}` : ""} បានហួសកំណត់ហើយ។ សូមបង់ប្រាក់ ឬទាក់ទងមកយើងខ្ញុំ។`;
    case "payment_received":
      return `សួស្តី ${name} យើងបានទទួលប្រាក់${amount ? `ចំនួន ${amount}` : ""}${roomKm} រួចរាល់ហើយ។${receipt ? ` លេខបង្កាន់ដៃ៖ ${receipt}។` : ""} សូមអរគុណ។`;
    case "contract_ending":
      return `សួស្តី ${name} កិច្ចសន្យាជួល${roomKm} របស់អ្នកជិតផុតកំណត់ហើយ${endDate ? ` នៅថ្ងៃទី ${endDate}` : ""}។ សូមទាក់ទងមកយើងខ្ញុំដើម្បីបន្តកិច្ចសន្យា ឬចាកចេញ។`;
  }
}
