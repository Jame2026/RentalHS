import { application } from "../../config/application";
import { prisma } from "../../database/prisma";

// Opt in explicitly: never put an arbitrary property photo on a bill.
const files = {
  where: {
    OR: [
      { kind: "payment_qr" as const },
      {
        kind: "gallery" as const,
        fileName: "invoice-logo.png",
        mimeType: "image/png",
      },
    ],
  },
  orderBy: { createdAt: "desc" as const },
};
const property = { include: { files } };
export function previewProperty(id: string) {
  if (application.demo) return null;
  return prisma.property.findUniqueOrThrow({ where: { id }, ...property });
}

const floor = { select: { name: true, number: true, property } };
const tenants = {
  orderBy: [{ isPrimary: "desc" as const }, { tenantId: "asc" as const }],
  take: 1,
  select: { tenant: { select: { phone: true, language: true } } },
};

type Source =
  { invoiceId: string } | { contractId: string; propertyId: string };

// Only called after resolving the scoped invoice or billable contract.
export async function printDetails(source: Source) {
  if (application.demo) return null;
  const where =
    "invoiceId" in source
      ? { invoices: { some: { id: source.invoiceId } } }
      : {
          id: source.contractId,
          room: { floor: { propertyId: source.propertyId } },
        };
  const row = await prisma.contract.findFirstOrThrow({
    where,
    select: {
      number: true,
      tenants,
      room: { select: { floor } },
      invoices:
        "invoiceId" in source
          ? {
              where: { id: source.invoiceId },
              select: { kind: true },
            }
          : false,
    },
  });
  const location = row.room.floor;
  return {
    kind: row.invoices?.[0]?.kind ?? "monthly",
    number: row.number,
    tenant: row.tenants[0]?.tenant,
    floor: location.name || String(location.number),
    property: location.property,
  };
}
