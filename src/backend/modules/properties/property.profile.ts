import { Prisma, type Property } from "@prisma/client";
import type {
  PropertyBilling,
  PropertyInput,
  PropertyUpdateInput,
} from "../../../shared/schemas/property.schema.ts";
import { amenities } from "../../../shared/schemas/property.schema.ts";
import { parseTelegram } from "../../../shared/utils/telegram.ts";
import type { PropertyProfile } from "../../../shared/types/property.types.ts";
import { asDate, loadRates, type Rate } from "../billing/billing.repository.ts";
import type { Tx } from "../contracts/contract.common.ts";

type Input = PropertyInput | PropertyUpdateInput;
type Rates = Map<string, Rate>;

// "2.50" -> "2.5", so a saved value and a typed one compare equal.
const plain = (value: string) =>
  /^-?\d+\.\d+$/.test(value) ? value.replace(/\.?0+$/, "") : value;
const number = (value: Prisma.Decimal | null) =>
  value ? plain(value.toString()) : "";

// The columns of everything but the code, the floors and billing.
export const profileColumns = (input: Input) => ({
  name: input.name,
  nameKm: input.nameKm === undefined ? undefined : input.nameKm || null,
  type: input.type,
  status: input.status,
  description: input.description || null,
  address: input.address,
  commune: input.commune || null,
  district: input.district,
  province: input.province,
  postalCode: input.postalCode || null,
  country: input.country,
  latitude: input.latitude || null,
  longitude: input.longitude || null,
  mapsUrl: input.mapsUrl || null,
  ownerName: input.ownerName,
  ownerPhone: input.ownerPhone,
  ownerEmail: input.ownerEmail || null,
  ownerSex:
    input.ownerSex === undefined ? undefined : input.ownerSex || null,
  ownerYear:
    input.ownerYear === undefined
      ? undefined
      : input.ownerYear
        ? Number(input.ownerYear)
        : null,
  ownerNationalId:
    input.ownerNationalId === undefined
      ? undefined
      : input.ownerNationalId || null,
  ownerAddress:
    input.ownerAddress === undefined ? undefined : input.ownerAddress || null,
  ownerTelegram:
    input.ownerTelegram === undefined
      ? undefined
      : parseTelegram(input.ownerTelegram),
  managerName: input.managerName || null,
  managerPhone: input.managerPhone || null,
  managerEmail:
    input.managerEmail === undefined ? undefined : input.managerEmail || null,
  emergencyContact: input.emergencyContact || null,
  amenities: amenities.filter((key) => input.amenities.includes(key)),
  curfew: input.curfew || null,
  petsAllowed: input.petsAllowed,
  smokingAllowed: input.smokingAllowed,
  houseRules: input.houseRules || null,
});

export const billingColumns = (billing: PropertyBilling) => ({
  currency: billing.currency,
  trashFee: billing.trashFee || "0",
  wifiFee: billing.wifiFee || "0",
  motorbikeFee: billing.motorbikeFee || "0",
  carFee: billing.carFee || "0",
  commonFee: billing.commonFee || "0",
  dueDay: Number(billing.dueDay),
  graceDays: Number(billing.graceDays || 0),
  lateFeeType: billing.lateFeeType === "default" ? null : billing.lateFeeType,
  lateFeeValue:
    billing.lateFeeType === "fixed" || billing.lateFeeType === "percentage"
      ? billing.lateFeeValue
      : null,
  depositMonths: billing.depositMonths || null,
  bankName: billing.bankName || null,
  accountName: billing.accountName || null,
  accountNumber: billing.accountNumber || null,
  paymentNote: billing.paymentNote || null,
});

// The saved form. Without seesMoney the owner's contacts and billing are left
// out.
export function toProfile(
  property: Property & { floors: { number: number }[] },
  rates: Rates,
  seesMoney: boolean,
): PropertyProfile {
  const electricity = rates.get(property.id + ":electricity");
  const water = rates.get(property.id + ":water");
  const owner = (value: string | null) => (seesMoney && value) || "";
  // 0 is the column default, so it shows as an empty field.
  const fee = (value: Prisma.Decimal) => (value.isZero() ? "" : number(value));
  return {
    name: property.name,
    nameKm: property.nameKm ?? "",
    code: property.code,
    type: property.type,
    status: property.status,
    floors: String(property.floors.at(-1)?.number ?? 1),
    description: property.description ?? "",
    address: property.address ?? "",
    commune: property.commune ?? "",
    district: property.district ?? "",
    province: property.province ?? "",
    postalCode: property.postalCode ?? "",
    country: property.country ?? "",
    latitude: number(property.latitude),
    longitude: number(property.longitude),
    mapsUrl: property.mapsUrl ?? "",
    ownerName: owner(property.ownerName),
    ownerPhone: owner(property.ownerPhone),
    ownerEmail: owner(property.ownerEmail),
    ownerSex: seesMoney ? (property.ownerSex ?? "") : "",
    ownerYear:
      seesMoney && property.ownerYear !== null
        ? String(property.ownerYear)
        : "",
    ownerNationalId: owner(property.ownerNationalId),
    ownerAddress: owner(property.ownerAddress),
    ownerTelegram: owner(property.ownerTelegram),
    managerName: property.managerName ?? "",
    managerPhone: property.managerPhone ?? "",
    managerEmail: property.managerEmail ?? "",
    emergencyContact: property.emergencyContact ?? "",
    amenities: amenities.filter((key) => property.amenities.includes(key)),
    curfew: property.curfew ?? "",
    petsAllowed: property.petsAllowed,
    smokingAllowed: property.smokingAllowed,
    houseRules: property.houseRules ?? "",
    billing: seesMoney
      ? {
          currency: property.currency,
          electricityRate: plain(electricity?.unitPrice ?? ""),
          waterBasis: water?.basis ?? "metered",
          waterRate: plain(water?.unitPrice ?? ""),
          trashFee: fee(property.trashFee),
          wifiFee: fee(property.wifiFee),
          motorbikeFee: fee(property.motorbikeFee),
          carFee: fee(property.carFee),
          commonFee: fee(property.commonFee),
          dueDay: property.dueDay ? String(property.dueDay) : "",
          graceDays: String(property.graceDays),
          lateFeeType: property.lateFeeType ?? "default",
          lateFeeValue: number(property.lateFeeValue),
          depositMonths: number(property.depositMonths),
          bankName: property.bankName ?? "",
          accountName: property.accountName ?? "",
          accountNumber: property.accountNumber ?? "",
          paymentNote: property.paymentNote ?? "",
        }
      : null,
  };
}

// A new price starts today and the old one stays for earlier months. The first
// price also covers months from before it was entered.
export async function saveRates(
  tx: Tx,
  propertyId: string,
  billing: PropertyBilling,
  today: string,
) {
  const before: Record<string, string | undefined> = {};
  const after: Record<string, string> = {};
  const current = await loadRates(tx, [propertyId], asDate(today));
  for (const utility of ["electricity", "water"] as const) {
    const saved = current.get(propertyId + ":" + utility);
    const next = {
      unitPrice:
        utility === "water" ? billing.waterRate : billing.electricityRate,
      currency: billing.currency,
      basis: utility === "water" ? billing.waterBasis : ("metered" as const),
    };
    if (
      saved &&
      saved.currency === next.currency &&
      saved.basis === next.basis &&
      new Prisma.Decimal(saved.unitPrice).equals(next.unitPrice)
    )
      continue;
    const effectiveFrom = asDate(saved ? today : "2000-01-01");
    const row = await tx.utilityRate.upsert({
      where: {
        propertyId_utility_effectiveFrom: {
          propertyId,
          utility,
          effectiveFrom,
        },
      },
      update: next,
      create: { propertyId, utility, effectiveFrom, ...next },
    });
    before[utility + "Rate"] = saved?.unitPrice;
    after[utility + "Rate"] = row.unitPrice.toString();
    if (utility === "water") {
      before.waterBasis = saved?.basis;
      after.waterBasis = row.basis;
    }
  }
  return { before, after };
}
