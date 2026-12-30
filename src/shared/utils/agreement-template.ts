import {
  agreementFieldKeys,
  type AgreementFieldKey,
  type AgreementGender,
  type AgreementPart,
  type AgreementSnapshot,
  type AgreementStatus,
} from "../types/agreement.types.ts";
import { khmerMonths } from "./date.ts";
import { toKhmerNumber } from "./khmer-number.ts";

const fieldSet = new Set<string>(agreementFieldKeys);

export type AgreementLanguage = "km" | "en";

// Exact Khmer opening paragraph from the reference A4 template (`-_compress.pdf`).
// Personal landlord/tenant details are replaced with {field} placeholders — never
// hardcode real names, IDs, addresses, or phone numbers.
export const defaultOpeningParagraphKm =
  "ភាគីម្ចាស់ផ្ទះ ៖ យោងទៅតាមកិច្ចសន្យាព្រមព្រៀងនេះ ធ្វើឡើងរវាងលោក {a_name} ភេទ{a_sex} ជនជាតិខ្មែរ ដែលជាម្ចាស់បន្ទប់ជួលស្របច្បាប់ដែលមានអាសយដ្ឋាន {a_address} ជាកម្មសិទ្ធិករនៃបន្ទប់ជួលហៅកាត់ថាភាគី “ក” យល់ព្រមជួលបន្ទប់ {room} ។\nភាគីអ្នកជួល ៖ ខ្ញុំបាទ/នាងខ្ញុំ/ឈ្មោះ {tenant_name} ភេទ {tenant_sex} ជនជាតិ {tenant_ethnicity} សញ្ជាតិខ្មែរ កាន់អត្តសញ្ញាណប័ណ្ណលេខ ឬលិខិតឆ្លងដែនលេខ {tenant_id} ដែលមានទីលំនៅ {tenant_address} ទូរស័ព្ទលេខ {tenant_phone} ដែលហៅកាត់ថាភាគី “ខ” ។";

export const defaultOpeningParagraphEn =
  "Landlord (Party A): Pursuant to this agreement made between {a_name}, sex {a_sex}, Cambodian national, lawful owner of the rental room located at {a_address}, hereinafter referred to as Party “A”, agrees to rent room {room}.\nTenant (Party B): I, {tenant_name}, sex {tenant_sex}, ethnicity {tenant_ethnicity}, Cambodian national, holding National ID / Passport No. {tenant_id}, residing at {tenant_address}, phone {tenant_phone}, hereinafter referred to as Party “B”.";

export const defaultSignatureLineKm = "";
export const defaultSignatureLineEn = "";

export const defaultClausesKm = [
  {
    id: "clause-1",
    title: "ប្រការ ១",
    text: "កិច្ចព្រមព្រៀងជួលនេះគិតចាប់ពីថ្ងៃទី {start_date} ក្នុងតម្លៃឈ្នួល {rent} ដុល្លាអាមេរិច ក្នុងមួយខែដោយមិនរាប់ចូលការចំណាយផ្សេងៗដែលប្រើប្រាស់ដោយភាគី “ខ” ដែលស្ថិតក្នុងកំឡុងនៃការស្នាក់នៅឡើយ ។",
    enabled: true,
  },
  {
    id: "clause-2",
    title: "ប្រការ ២",
    text: "ភាគី “ខ” យល់ព្រមកក់ប្រាក់ថ្លៃឈ្នួលបន្ទប់ចំនួន {min_stay} ខែឱ្យទៅភាគី “ក” ស្មើនឹងចំនួន {deposit} ដុល្លាអាមេរិច ។",
    enabled: true,
  },
  {
    id: "clause-3",
    title: "ប្រការ ៣",
    text: "ក- ក្នុងកំឡុងពេលនៃការជួលបន្ទប់ ភាគី “ខ” ត្រូវបង់ថ្លៃឈ្នួលក្នុងតម្លៃពេញតាមកិច្ចព្រមព្រៀងដូចខាងលើ ហើយភាគី “ខ” ត្រូវផ្តល់ដំណឹងដល់ភាគី “ក” មួយខែមុនភាគី “ខ” បញ្ចប់កិច្ចសន្យានេះ ។\nខ- កិច្ចព្រមព្រៀងនេះនឹងត្រូវបញ្ចប់ ហើយមានការត្រួតពិនិត្យទ្រព្យសម្បត្តិ និងសម្ភារៈផ្សេងៗដោយមានការចូលរួមពីភាគីទាំងពីរ មុនភាគី “ខ” បញ្ចប់នៃការជួលបន្ទប់ជួលនេះ ។",
    enabled: true,
  },
  {
    id: "clause-4",
    title: "ប្រការ ៤",
    text: "ក- ភាគី “ខ” នឹងប្រើប្រាស់បន្ទប់នេះជាកន្លែងធ្វើការ ឬ ស្នាក់នៅ ក្នុងកំឡុងពេលនៃកិច្ចសន្យា ។ ភាគី “ខ” មិនត្រូវយកបន្ទប់ជួលនេះធ្វើជាកន្លែងប្រកបអាជីវកម្មខុសច្បាប់ផ្សេងៗ (គ្រឿងញៀន) គណបក្សនយោបាយ ឬសកម្មភាពទាំងឡាយណាប្រឆាំងនឹងច្បាប់ នៃព្រះរាជាណាចក្រកម្ពុជាឡើយ ។\nខ- ប្រសិនបើភាគី “ខ” ប្រើប្រាស់បន្ទប់ជួលនេះ ខុសនឹងគោលបំណងខាងលើ កិច្ចសន្យានេះនឹងត្រូវបញ្ចប់ភ្លាមៗ ហើយភាគី “ខ” នឹងទទួលខុសត្រូវចំពោះមុខច្បាប់ រាល់សកម្មភាពរបស់ខ្លួនដែលបានប្រព្រឹត្តនៅក្នុងបន្ទប់ជួលនេះ ។",
    enabled: true,
  },
  {
    id: "clause-5",
    title: "ប្រការ ៥",
    text: "ភាគី “ខ” ត្រូវចូលរួមសម្អាត និងថែរក្សាសម្ភារៈក្នុងបន្ទប់ជួលនេះ ។ រាល់ការខូចខាតទាំងឡាយណាដែលបង្ករដោយភាគី “ខ” នោះទទួលខុសត្រូវទាំងស្រុង។",
    enabled: true,
  },
  {
    id: "clause-6",
    title: "ប្រការ ៦",
    text: "ភាគី “ក” មានសិទ្ធិគ្រប់គ្រាន់ក្នុងការចូលត្រួតពិនិត្យបន្ទប់ ក្នុងរយៈពេលនៃការជួលនេះដោយជូនដំណឹងដល់ភាគី “ខ” ជាមុនយ៉ាងហោចណាស់ឱ្យបាន ២៤ម៉ោង ។",
    enabled: true,
  },
  {
    id: "clause-7",
    title: "ប្រការ ៧",
    text: "ភាគីទាំងពីរបានព្រមព្រៀងទទួលស្គាល់គ្រប់លក្ខខណ្ឌនៃកិច្ចព្រមព្រៀងនេះ ប្រសិនបើភាគីណាមួយមិនអនុវត្តតាមកិច្ចព្រៀងនេះ ភាគីនោះនឹងត្រូវទទួលខុសត្រូវចំពោះមុខច្បាប់ទាំងស្រុង ។",
    enabled: true,
  },
  {
    id: "clause-8",
    title: "ប្រការ ៨",
    text: "ការប្រើប្រាស់៖\nក- តម្លៃភ្លើង {electricity_rate} ក្នុងមួយ KHW\nខ- តម្លៃទឹក {water_rate} ក្នុងមួយម៉ែត្រគីប",
    enabled: true,
  },
];

export const defaultClausesEn = [
  {
    id: "clause-1",
    title: "Clause 1",
    text: "This rental agreement commences on {start_date} at a monthly rent of {rent} USD per month, excluding utility and other expenses used by Party “B” during the stay.",
    enabled: true,
  },
  {
    id: "clause-2",
    title: "Clause 2",
    text: "Party “B” agrees to pay a security deposit equal to {min_stay} month(s) of rent to Party “A”, totaling {deposit} USD.",
    enabled: true,
  },
  {
    id: "clause-3",
    title: "Clause 3",
    text: "a- During the rental period, Party “B” shall pay rent in full in accordance with this agreement and give Party “A” one month prior notice before terminating this agreement.\nb- This agreement ends only after a joint inspection of property and furnishings by both parties before Party “B” vacates the room.",
    enabled: true,
  },
  {
    id: "clause-4",
    title: "Clause 4",
    text: "a- Party “B” shall use this room solely as a residence or workplace during the term. Party “B” must not use the room for illegal business (such as drugs), political parties, or any activity against the laws of the Kingdom of Cambodia.\nb- If Party “B” violates this purpose, this agreement terminates immediately and Party “B” bears full legal responsibility for all actions inside the room.",
    enabled: true,
  },
  {
    id: "clause-5",
    title: "Clause 5",
    text: "Party “B” must keep the room clean and care for all furnishings inside. Any damage caused by Party “B” is solely Party “B”'s responsibility.",
    enabled: true,
  },
  {
    id: "clause-6",
    title: "Clause 6",
    text: "Party “A” has the right to inspect the room during the rental term by giving Party “B” at least 24 hours advance notice.",
    enabled: true,
  },
  {
    id: "clause-7",
    title: "Clause 7",
    text: "Both parties agree to abide by all terms of this agreement. Any party failing to comply bears full responsibility under the law.",
    enabled: true,
  },
  {
    id: "clause-8",
    title: "Clause 8",
    text: "Utilities:\na- Electricity: {electricity_rate} per kWh\nb- Water: {water_rate} per cubic meter",
    enabled: true,
  },
];

const englishMonths = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const khmerSexLabels: Record<AgreementGender, string> = {
  male: "ប្រុស",
  female: "ស្រី",
  other: "ផ្សេងៗ",
};

const englishSexLabels: Record<AgreementGender, string> = {
  male: "Male",
  female: "Female",
  other: "Other",
};

export function isAgreementFieldKey(key: string): key is AgreementFieldKey {
  return fieldSet.has(key);
}

export function formatAgreementSex(
  value: AgreementGender | "" | null | undefined,
  language: AgreementLanguage = "km",
): string {
  if (!value) return "";
  return (language === "en" ? englishSexLabels : khmerSexLabels)[value] ?? "";
}

// Formats a number with Khmer digits (km) or ASCII digits (en).
export function formatAgreementNumber(
  value: number | string | null | undefined,
  language: AgreementLanguage = "km",
): string {
  if (value === null || value === undefined || value === "") return "";
  const text = String(value).trim();
  return language === "en" ? text : toKhmerNumber(text);
}

// Formats a YYYY-MM-DD string or Date in Khmer ("៥ មករា ២០២៦") or English ("5 January 2026").
export function formatAgreementDate(
  value: Date | string | null | undefined,
  language: AgreementLanguage = "km",
): string {
  if (!value) return "";
  let year: number;
  let month: number;
  let day: number;
  if (typeof value === "string") {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
    if (!match) return "";
    year = Number(match[1]);
    month = Number(match[2]);
    day = Number(match[3]);
  } else {
    if (Number.isNaN(value.getTime())) return "";
    year = value.getUTCFullYear();
    month = value.getUTCMonth() + 1;
    day = value.getUTCDate();
  }
  const monthName = (language === "en" ? englishMonths : khmerMonths)[
    month - 1
  ];
  if (!monthName || day < 1 || day > 31) return "";
  return language === "en"
    ? `${day} ${monthName} ${year}`
    : `${toKhmerNumber(day)} ${monthName} ${toKhmerNumber(year)}`;
}

export type AgreementFieldValues = Partial<
  Record<AgreementFieldKey, string | number | Date | null | undefined>
>;

export type AgreementValueInput = {
  rent?: string | number | null;
  deposit?: string | number | null;
  startDate?: Date | string | null;
  minStayMonths?: number | null;
  dueDay?: number | null;
  lateFeePerDay?: number | string | null;
  cutoffDay?: number | null;
  electricityRate?: string | number | null;
  waterRate?: string | number | null;
  room?: string | null;
  propertyAddress?: string | null;
  tenant?: {
    name?: string | null;
    sex?: AgreementGender | "" | null;
    year?: number | null;
    birthDate?: Date | string | null;
    ethnicity?: string | null;
    occupation?: string | null;
    nationalId?: string | null;
    homeAddress?: string | null;
    phone?: string | null;
  };
  landlord?: {
    name?: string | null;
    sex?: AgreementGender | "" | null;
    year?: number | null;
    id?: string | null;
    address?: string | null;
    phone?: string | null;
  };
  signDate?: Date | string | null;
};

function tenantYearOf(
  tenant: AgreementValueInput["tenant"],
  language: AgreementLanguage,
): string {
  if (!tenant) return "";
  if (tenant.year !== null && tenant.year !== undefined)
    return formatAgreementNumber(tenant.year, language);
  if (!tenant.birthDate) return "";
  if (typeof tenant.birthDate === "string") {
    const match = /^(\d{4})/.exec(tenant.birthDate.trim());
    return match ? formatAgreementNumber(match[1], language) : "";
  }
  return Number.isNaN(tenant.birthDate.getTime())
    ? ""
    : formatAgreementNumber(tenant.birthDate.getUTCFullYear(), language);
}

const textOf = (value: string | null | undefined) => (value ?? "").trim();

// Builds the map of placeholder values formatted for Khmer or English agreement rendering.
// Room codes (e.g. "CR-001") are intentionally left unchanged.
export function buildAgreementFieldValues(
  input: AgreementValueInput,
  language: AgreementLanguage = "km",
): Record<AgreementFieldKey, string> {
  return {
    rent: formatAgreementNumber(input.rent, language),
    deposit: formatAgreementNumber(input.deposit, language),
    start_date: formatAgreementDate(input.startDate, language),
    min_stay: formatAgreementNumber(input.minStayMonths, language),
    due_day: formatAgreementNumber(input.dueDay, language),
    late_fee: formatAgreementNumber(input.lateFeePerDay, language),
    cutoff_day: formatAgreementNumber(input.cutoffDay, language),
    electricity_rate: textOf(
      input.electricityRate !== null && input.electricityRate !== undefined
        ? String(input.electricityRate)
        : "",
    ),
    water_rate: textOf(
      input.waterRate !== null && input.waterRate !== undefined
        ? String(input.waterRate)
        : "",
    ),
    // Room codes such as CR-001 stay unchanged.
    room: textOf(input.room),
    property_address: textOf(input.propertyAddress),
    tenant_name: textOf(input.tenant?.name),
    tenant_sex: formatAgreementSex(input.tenant?.sex, language),
    tenant_year: tenantYearOf(input.tenant, language),
    tenant_ethnicity: textOf(input.tenant?.ethnicity),
    tenant_job: textOf(input.tenant?.occupation),
    tenant_id: textOf(input.tenant?.nationalId),
    tenant_address: textOf(input.tenant?.homeAddress),
    tenant_phone: textOf(input.tenant?.phone),
    a_name: textOf(input.landlord?.name),
    a_sex: formatAgreementSex(input.landlord?.sex, language),
    a_year: formatAgreementNumber(input.landlord?.year, language),
    a_id: textOf(input.landlord?.id),
    a_address: textOf(input.landlord?.address),
    a_phone: textOf(input.landlord?.phone),
    sign_date: formatAgreementDate(input.signDate, language),
  };
}

const tokenPattern = /\{([a-zA-Z0-9_]+)\}/g;

// Finds any `{token}` placeholders that are not supported field keys.
export function findUnknownAgreementFields(text: string): string[] {
  const unknown = new Set<string>();
  for (const match of text.matchAll(tokenPattern)) {
    const key = match[1];
    if (!isAgreementFieldKey(key)) unknown.add(key);
  }
  return [...unknown];
}

// Replaces supported `{field}` tokens in `text`, returning ordered parts so
// the UI can highlight populated and empty fields differently.
export function renderAgreementParts(
  text: string,
  values: AgreementFieldValues,
): AgreementPart[] {
  const parts: AgreementPart[] = [];
  let cursor = 0;
  for (const match of text.matchAll(tokenPattern)) {
    const start = match.index ?? 0;
    const key = match[1];
    if (!isAgreementFieldKey(key)) continue;
    if (start > cursor) {
      parts.push({ type: "text", value: text.slice(cursor, start) });
    }
    const raw = values[key];
    let formatted = "";
    if (raw instanceof Date) {
      formatted = formatAgreementDate(raw);
    } else if (typeof raw === "number") {
      formatted = formatAgreementNumber(raw);
    } else if (typeof raw === "string") {
      formatted =
        key === "start_date" || key === "sign_date"
          ? formatAgreementDate(raw) || raw.trim()
          : raw.trim();
    }
    parts.push({
      type: "field",
      key,
      value: formatted,
      empty: formatted.length === 0,
    });
    cursor = start + match[0].length;
  }
  if (cursor < text.length) {
    parts.push({ type: "text", value: text.slice(cursor) });
  }
  return parts;
}

export function findMissingAgreementFields(
  snapshot: Pick<
    AgreementSnapshot,
    "openingParagraph" | "clauses" | "signatureLine"
  >,
  values: AgreementFieldValues,
): AgreementFieldKey[] {
  const missing = new Set<AgreementFieldKey>();
  const texts = [
    snapshot.openingParagraph,
    ...snapshot.clauses.filter((c) => c.enabled).map((c) => `${c.title}\n${c.text}`),
    snapshot.signatureLine,
  ];
  for (const text of texts) {
    for (const part of renderAgreementParts(text, values)) {
      if (part.type === "field" && part.empty) missing.add(part.key);
    }
  }
  return [...missing];
}

export type AgreementStatusInput = {
  printedAt: Date | string | null;
  signedAt: Date | string | null;
  signedFilePaths: readonly string[];
  missingFields: readonly AgreementFieldKey[];
};

// Derived status, never stored on the contract agreement row.
export function calculateAgreementStatus(
  input: AgreementStatusInput,
): AgreementStatus {
  if (input.signedAt && input.signedFilePaths.length > 0) return "signed";
  if (input.printedAt) return "waiting_for_thumbprints";
  if (input.missingFields.length > 0) return "details_missing";
  return "ready_to_print";
}

const blankDotPattern = /\.{3,}|…+/g;

export type AgreementClauseBlank = {
  key: string;
  clauseId: string;
  clauseNumber: number;
  blankIndex: number;
  before: string;
  after: string;
};

export function clauseBlankKey(clauseId: string, index: number) {
  return `blank:${clauseId}:${index}`;
}

export function findClauseBlanks(
  clauses: readonly { id: string; text: string; enabled: boolean }[],
): AgreementClauseBlank[] {
  const blanks: AgreementClauseBlank[] = [];
  let clauseNumber = 0;
  for (const clause of clauses) {
    if (!clause.enabled) continue;
    clauseNumber += 1;
    let index = 0;
    for (const match of clause.text.matchAll(blankDotPattern)) {
      const start = match.index ?? 0;
      const end = start + match[0].length;
      const before = clause.text
        .slice(Math.max(0, start - 26), start)
        .replace(/\s+/g, " ")
        .trim();
      const after = clause.text
        .slice(end, end + 18)
        .replace(/\s+/g, " ")
        .trim();
      blanks.push({
        key: clauseBlankKey(clause.id, index),
        clauseId: clause.id,
        clauseNumber,
        blankIndex: index,
        before,
        after,
      });
      index += 1;
    }
  }
  return blanks;
}

export function fillClauseBlanks(
  text: string,
  clauseId: string,
  customValues: Readonly<Record<string, string>> | undefined,
): string {
  if (!customValues) return text;
  let index = 0;
  return text.replace(blankDotPattern, (dots) => {
    const value = (customValues[clauseBlankKey(clauseId, index)] ?? "").trim();
    index += 1;
    return value || dots;
  });
}
