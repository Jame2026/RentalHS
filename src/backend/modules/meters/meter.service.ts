import type {
  MeterCell,
  MeterReadingRow,
  MeterReadingsPageData,
  MeterReadingsView,
} from "@/shared/types/meter-reading.types";
import type {
  ReplaceMeterInput,
  SaveReadingsInput,
  UtilityKind,
} from "@/shared/schemas/meter-reading.schema";
import type { BillingQuery } from "@/shared/schemas/billing.schema";
import { billingMonth, localDate } from "@/shared/utils/date";
import { permittedProperties } from "../../auth/authorize";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { requireAuth } from "../../guards/require-auth";
import { logger } from "../../lib/logger";
import {
  formatDecimal,
  multiplyToMinor,
  parseDecimal,
  subtract,
} from "../billing/billing.calculator";
import { loadContracts, loadProperties } from "../billing/billing.repository";
import { sampleContracts } from "../billing/billing.sample";
import type { ContractInput } from "../billing/billing.types";
import { startDueRenewals } from "../contracts/contract.rollover";
import { replaceMeter, saveReadings } from "./meter.repository";

function add(a: string, b: string) {
  const { units, scale } = parseDecimal(b);
  return formatDecimal(subtract(a, formatDecimal({ units: -units, scale })));
}

export function toCell(
  contract: ContractInput,
  utility: UtilityKind,
  money: boolean,
): MeterCell {
  const { meters, flat, rate } = contract[utility];
  const open = meters.find((meter) => !meter.removed);
  const used = (meter: { previous: string | null; current: string | null }) =>
    meter.previous !== null && meter.current !== null
      ? formatDecimal(subtract(meter.current, meter.previous))
      : null;
  const parts = meters.map(used);
  const earlier = meters
    .filter((meter) => meter.removed)
    .reduce((sum, meter) => add(sum, used(meter) ?? "0"), "0");
  const usage =
    open && parts.every((part) => part !== null)
      ? parts.reduce<string>((sum, part) => add(sum, part!), "0")
      : null;
  let kind: MeterCell["kind"] = "metered";
  if (flat) kind = "flat";
  else if (!meters.length) kind = "none";
  return {
    kind,
    meterId: open?.meterId ?? null,
    serial: open?.serial ?? "",
    previous: open?.previous ?? null,
    current: open?.current ?? null,
    earlier,
    usage,
    charge:
      money && usage !== null && rate
        ? {
            minor: multiplyToMinor(
              usage,
              rate.unitPrice,
              rate.currency,
            ).toString(),
            currency: rate.currency,
          }
        : null,
    rate: money ? rate : null,
  };
}

type Names = Map<string, string | null>;
const toRow = (
  contract: ContractInput,
  money: boolean,
  names: Names,
): MeterReadingRow => ({
  contractId: contract.id,
  roomId: contract.roomId,
  room: contract.room,
  property: contract.property,
  tenant: contract.tenant,
  tenantKm: names.get(contract.tenantId) ?? "",
  billed: !!contract.invoice,
  electricity: toCell(contract, "electricity", money),
  water: toCell(contract, "water", money),
});

export async function getMeterReadings({
  period,
  propertyId,
}: BillingQuery): Promise<MeterReadingsView> {
  const started = period <= billingMonth(new Date());
  const base = { period, propertyId: propertyId ?? null };
  if (application.demo)
    return {
      ...base,
      properties: [{ id: "sample", name: "សំណង់ផ្ទះជួល A" }],
      place: null,
      canSave: started,
      canBill: true,
      rows: sampleContracts().map((row) => toRow(row, true, new Map())),
      sample: true,
    };
  const actor = await requireAuth();
  const scope = permittedProperties(actor, "readings:record");
  if (!scope.length) throw new AppError("FORBIDDEN");
  if (propertyId && !scope.includes(propertyId))
    throw new AppError("NOT_FOUND");
  // Staff enter readings but do not see what they cost.
  const money = permittedProperties(actor, "invoices:read");
  await startDueRenewals(prisma);
  const [properties, contracts] = await Promise.all([
    loadProperties(prisma, scope),
    loadContracts(prisma, propertyId ? [propertyId] : scope, period),
  ]);
  const names: Names = new Map(
    (
      await prisma.tenant.findMany({
        where: { id: { in: contracts.map((row) => row.tenantId) } },
        select: { id: true, nameKm: true },
      })
    ).map((row) => [row.id, row.nameKm]),
  );
  const only = propertyId ?? (properties.length === 1 ? properties[0].id : "");
  const place = only
    ? await prisma.property.findUnique({
        where: { id: only },
        select: { name: true, nameKm: true, district: true },
      })
    : null;
  return {
    ...base,
    properties,
    place: place && {
      name: place.name,
      nameKm: place.nameKm ?? "",
      area: place.district ?? "",
    },
    canSave: started,
    canBill: money.length > 0,
    rows: contracts.map((row) =>
      toRow(row, money.includes(row.propertyId), names),
    ),
    sample: false,
  };
}

export async function getMeterReadingsPage(
  query: BillingQuery,
): Promise<MeterReadingsPageData> {
  try {
    return { state: "ready", ...(await getMeterReadings(query)) };
  } catch (error) {
    if (error instanceof AppError && error.code === "FORBIDDEN")
      return { state: "denied" };
    if (error instanceof AppError && error.code === "NOT_FOUND")
      return { state: "notFound" };
    throw error;
  }
}

async function recorder() {
  if (application.demo) throw new AppError("FORBIDDEN");
  const actor = await requireAuth();
  const propertyIds = permittedProperties(actor, "readings:record");
  if (!propertyIds.length) throw new AppError("FORBIDDEN");
  return { userId: actor.userId, propertyIds };
}

export async function recordReadings(input: SaveReadingsInput) {
  const actor = await recorder();
  return saveReadings(prisma, actor, input, localDate(), (error) =>
    logger.error("Saving a meter reading failed", error),
  );
}

export async function changeMeter(meterId: string, input: ReplaceMeterInput) {
  return replaceMeter(prisma, await recorder(), meterId, input, localDate());
}
