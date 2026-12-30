import { automationSchema } from "../../../shared/schemas/billing.schema.ts";
import { isDeepStrictEqual } from "node:util";
import {
  ContractStatus,
  Currency,
  DocumentLanguage,
  Gender,
  InvoiceStatus,
  LateFeeType,
  NotificationChannel,
  PaymentMethod,
  PaymentStatus,
  Prisma,
  PropertyStatus,
  PropertyType,
  RateBasis,
  UtilityKind,
} from "@prisma/client";

type Fields = Record<string, unknown>;
type Format = (value: unknown) => string | number | boolean | undefined;
type Policy = Record<string, Format>;

const oneOf =
  (values: string[]): Format =>
  (value) =>
    typeof value === "string" && values.includes(value) ? value : undefined;
const currency = oneOf(Object.values(Currency));
const role = oneOf(["super_admin", "owner", "manager", "staff"]);
const numeric: Format = (value) => {
  if (typeof value === "bigint") return value.toString();
  if (Prisma.Decimal.isDecimal(value) && value.isFinite())
    return value.toString();
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^-?\d+(\.\d+)?$/.test(value)) return value;
};
const date: Format = (value) =>
  value instanceof Date && Number.isFinite(value.getTime())
    ? value.toISOString()
    : undefined;
const masked: Format = (value) => {
  if (typeof value !== "string") return undefined;
  const id = value.replace(/[^a-z0-9]/gi, "");
  return id.length > 4 ? `***${id.slice(-4)}` : "***";
};
const reference: Format = (value) =>
  typeof value === "string" && /^[A-Z0-9][A-Z0-9_-]{0,63}$/.test(value)
    ? value
    : undefined;

const messageFields: Record<
  string,
  (value: unknown) => Prisma.InputJsonValue | undefined
> = {
  invoiceIds: (value) => {
    if (!Array.isArray(value) || !value.length || value.length > 500) return;
    const ids = Array.from(value);
    if (
      ids.every(
        (id) =>
          typeof id === "string" && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(id),
      ) &&
      new Set(ids).size === ids.length
    )
      return ids;
  },
  tenantNumber: reference,
  roomNumber: reference,
  contractNumber: reference,
  invoiceNumber: reference,
  paymentNumber: reference,
  receiptNumber: reference,
  propertyCode: reference,
  currency,
  amountMinor: numeric,
  count: (value) =>
    typeof value === "number" && Number.isSafeInteger(value) && value >= 0
      ? value
      : undefined,
};

export function messageValues(input: Fields = {}): Prisma.InputJsonObject {
  const result: Record<string, Prisma.InputJsonValue> = {};
  for (const [field, format] of Object.entries(messageFields)) {
    if (!Object.hasOwn(input, field)) continue;
    const value = format(input[field]);
    if (value !== undefined) result[field] = value;
  }
  return result;
}

// A field approved for one table must not expose a same-named field elsewhere.
const tables: Record<string, Policy> = {
  billing: {
    enabled: (v) => automationSchema.shape.enabled.safeParse(v).data,
    day: (v) => automationSchema.shape.day.safeParse(v).data,
    time: (v) => automationSchema.shape.time.safeParse(v).data,
  },
  tenant: {
    phone: masked,
    emergencyPhone: masked,
    language: oneOf(Object.values(DocumentLanguage)),
    gender: oneOf(Object.values(Gender)),
    preferredChannel: oneOf(Object.values(NotificationChannel)),
  },
  occupant: {
    contact: masked,
    idNumber: masked,
    stayFrom: date,
    movedOutOn: date,
  },
  user: {
    phone: masked,
    role,
    locale: oneOf(["en", "km"]),
    active: (v) => (typeof v === "boolean" ? v : undefined),
  },
  property: {
    ownerPhone: masked,
    managerPhone: masked,
    accountNumber: masked,
    currency,
    type: oneOf(Object.values(PropertyType)),
    status: oneOf(Object.values(PropertyStatus)),
    trashFee: numeric,
    wifiFee: numeric,
    motorbikeFee: numeric,
    carFee: numeric,
    commonFee: numeric,
    dueDay: numeric,
    graceDays: numeric,
    lateFeeType: oneOf(Object.values(LateFeeType)),
    lateFeeValue: numeric,
    depositMonths: numeric,
  },
  room: {
    rent: numeric,
    currency,
    capacity: numeric,
    defaultDeposit: numeric,
    electricityRateOverride: numeric,
    waterRateOverride: numeric,
    trashFeeOverride: numeric,
    wifiFeeOverride: numeric,
  },
  contract: {
    rent: numeric,
    currency,
    status: oneOf(Object.values(ContractStatus)),
    electricityRate: numeric,
    waterRate: numeric,
    dueDay: numeric,
    startDate: date,
    endDate: date,
  },
  invoice: {
    status: oneOf(Object.values(InvoiceStatus)),
    totalMinor: numeric,
    currency,
    dueDate: date,
    exchangeRate: numeric,
  },
  payment: {
    status: oneOf(Object.values(PaymentStatus)),
    method: oneOf(Object.values(PaymentMethod)),
    amount: numeric,
    currency,
    exchangeRate: numeric,
  },
  deposit: {
    amount: numeric,
    amountMinor: numeric,
    currency,
    receivedAt: date,
    returnedAt: date,
  },
  expense: { amount: numeric, currency, expenseDate: date },
  fee: {
    amount: numeric,
    amountMinor: numeric,
    currency,
    startsOn: date,
    endsOn: date,
  },
  utility_rate: {
    unitPrice: numeric,
    currency,
    utility: oneOf(Object.values(UtilityKind)),
    basis: oneOf(Object.values(RateBasis)),
    effectiveFrom: date,
  },
  exchange_rate: {
    rate: numeric,
    base: currency,
    quote: currency,
    effectiveDate: date,
  },
};

// These don't even get a change marker. Never descend into a caller's object.
const excluded =
  /password|secret|token|session|cookie|credential|authorization|hash|body|payload|storage|fileKey|photoKey|requestKey|apiKey|privateKey|signedUrl|resetLink|inviteLink/i;

function difference(format: Format | undefined, from: unknown, to: unknown) {
  if (!format) return { changed: true };
  const before = from == null ? null : format(from);
  const after = to == null ? null : format(to);
  if (before === undefined || after === undefined) return { changed: true };
  return { before, after };
}

export function activityChanges(
  table: string,
  before: Fields = {},
  after: Fields = {},
) {
  const policy = Object.hasOwn(tables, table) ? tables[table] : {};
  const changes: Record<string, Prisma.InputJsonValue> = {};
  for (const field of new Set([
    ...Object.keys(before),
    ...Object.keys(after),
  ])) {
    if (!/^[a-z][a-z0-9_]*$/i.test(field) || excluded.test(field)) continue;
    if (
      field === "updatedAt" ||
      field === "createdAt" ||
      field in Object.prototype
    )
      continue;
    const from = before[field];
    const to = after[field];
    if (isDeepStrictEqual(from, to)) continue;
    changes[field] = difference(policy[field], from, to);
  }
  return changes;
}
