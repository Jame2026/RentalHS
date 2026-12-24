import { systemName } from "@/shared/constants/brand";
import { formatDateTime } from "@/shared/utils/date";

export type AccountMailKind =
  "invite" | "signup" | "email" | "reset" | "forgot";

type Content = { name: string; link: string; expires: Date };

// Plain-text account emails in English and Khmer: the language a new user
// reads is not known yet. Each holds a one-time link; never log the body.
const templates: Record<
  AccountMailKind,
  (content: Content) => { subject: string; en: string; km: string }
> = {
  invite: ({ name }) => ({
    subject: `You are invited to ${systemName} / ការអញ្ជើញចូលប្រើ ${systemName}`,
    en: `Hello ${name},\n\nAn administrator added you to ${systemName}. Open the link below to set your password and sign in.`,
    km: `សួស្តី ${name}\n\nអ្នកគ្រប់គ្រងបានបន្ថែមអ្នកទៅក្នុង ${systemName}។ សូមបើកតំណខាងក្រោម ដើម្បីកំណត់ពាក្យសម្ងាត់ និងចូលប្រើ។`,
  }),
  signup: ({ name }) => ({
    subject: `Finish your ${systemName} sign-up / បញ្ចប់ការចុះឈ្មោះ ${systemName}`,
    en: `Hello ${name},\n\nOpen the link below to set your password and start using ${systemName}. If you did not sign up, you can ignore this email.`,
    km: `សួស្តី ${name}\n\nសូមបើកតំណខាងក្រោម ដើម្បីកំណត់ពាក្យសម្ងាត់ និងចាប់ផ្តើមប្រើ ${systemName}។ បើអ្នកមិនបានចុះឈ្មោះ សូមមិនអើពើអ៊ីមែលនេះ។`,
  }),
  email: ({ name }) => ({
    subject: "Confirm your new email address / បញ្ជាក់អ៊ីមែលថ្មី",
    en: `Hello ${name},\n\nYour ${systemName} email address is being changed to this one. Open the link below to confirm it. Until then, the old address stays in use.`,
    km: `សួស្តី ${name}\n\nអ៊ីមែល ${systemName} របស់អ្នកកំពុងប្តូរមកអាសយដ្ឋាននេះ។ សូមបើកតំណខាងក្រោម ដើម្បីបញ្ជាក់។ មុនពេលបញ្ជាក់ អ៊ីមែលចាស់នៅតែប្រើបាន។`,
  }),
  reset: ({ name }) => ({
    subject: `Reset your ${systemName} password / កំណត់ពាក្យសម្ងាត់ ${systemName} ឡើងវិញ`,
    en: `Hello ${name},\n\nAn administrator sent you a link to set a new password. If you did not expect it, you can ignore this email.`,
    km: `សួស្តី ${name}\n\nអ្នកគ្រប់គ្រងបានផ្ញើតំណសម្រាប់កំណត់ពាក្យសម្ងាត់ថ្មី។ បើអ្នកមិនបានរំពឹងទុក សូមមិនអើពើអ៊ីមែលនេះ។`,
  }),
  // Asked for on the Forgot password page.
  forgot: ({ name }) => ({
    subject: `Reset your ${systemName} password / កំណត់ពាក្យសម្ងាត់ ${systemName} ឡើងវិញ`,
    en: `Hello ${name},\n\nWe received a request to reset your password. Open the link below to set a new one. If you did not ask for this, ignore this email and your password stays the same.`,
    km: `សួស្តី ${name}\n\nយើងបានទទួលសំណើកំណត់ពាក្យសម្ងាត់របស់អ្នកឡើងវិញ។ សូមបើកតំណខាងក្រោម ដើម្បីកំណត់ពាក្យសម្ងាត់ថ្មី។ បើអ្នកមិនបានស្នើ សូមមិនអើពើអ៊ីមែលនេះ ហើយពាក្យសម្ងាត់របស់អ្នកនៅដដែល។`,
  }),
};

export function accountMail(kind: AccountMailKind, content: Content) {
  const { subject, en, km } = templates[kind](content);
  const until = formatDateTime(content.expires);
  const text = [
    en,
    "",
    content.link,
    "",
    `This link works once and expires on ${until} (Phnom Penh time).`,
    "",
    "———",
    "",
    km,
    "",
    content.link,
    "",
    `តំណនេះប្រើបានតែម្តង និងផុតកំណត់នៅ ${until} (ម៉ោងភ្នំពេញ)។`,
  ].join("\n");
  return { subject, text };
}
