import type { PrismaClient } from "@prisma/client";
import type { EmailAgreementInput } from "../../../shared/schemas/contract.schema.ts";
import type { AgreementEmailResult } from "../../../shared/types/contract.types.ts";
import { AppError } from "../../errors/app-error.ts";
import {
  activityRoom,
  audit,
  contractActivity,
  inScope,
  isUniqueViolation,
  type ContractActor,
} from "./contract.common.ts";

export type AgreementMail = {
  subject: string;
  // Builds and sends the message.
  send: (recipient: string) => Promise<void>;
};

// Logs the message before sending, so an attempt is on record even if the
// server stops half way. The log's ID is the request key: a double click finds
// the first message and sends nothing more.
export async function emailAgreement(
  db: PrismaClient,
  actor: ContractActor,
  id: string,
  input: EmailAgreementInput,
  mail: AgreementMail,
): Promise<AgreementEmailResult> {
  const answer = (
    status: AgreementEmailResult["status"],
    duplicate = false,
  ) => ({ id, status, duplicate, sample: false });
  const contract = await db.contract.findFirst({
    where: { id, ...inScope(actor.propertyIds) },
    select: {
      id: true,
      number: true,
      room: { select: activityRoom },
      tenants: {
        orderBy: [
          { isPrimary: "desc" },
          { createdAt: "asc" },
          { tenantId: "asc" },
        ],
        take: 1,
        select: { tenant: { select: { id: true, email: true } } },
      },
    },
  });
  const tenant = contract?.tenants[0]?.tenant;
  if (!contract || !tenant) throw new AppError("NOT_FOUND");
  // The confirmed address must be the one on the tenant's record now.
  if (!tenant.email || tenant.email !== input.recipient)
    throw new AppError("CONFLICT");
  try {
    await db.emailLog.create({
      data: {
        id: input.requestKey,
        contractId: id,
        tenantId: tenant.id,
        kind: "agreement",
        recipient: tenant.email,
        subject: mail.subject,
        createdById: actor.userId,
      },
    });
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const first = await db.emailLog.findUniqueOrThrow({
      where: { id: input.requestKey },
    });
    if (first.contractId !== id) throw new AppError("CONFLICT");
    return answer(first.status, true);
  }
  let status: "sent" | "failed" = "sent";
  let code: string | null = null;
  try {
    await mail.send(tenant.email);
  } catch (error) {
    status = "failed";
    // Only a short code: a full message can hold addresses or credentials.
    const value = (error as { code?: unknown }).code;
    code =
      typeof value === "string" && /^[A-Z_0-9]{1,40}$/.test(value)
        ? value
        : "FAILED";
  }
  await db.$transaction(async (tx) => {
    await tx.emailLog.update({
      where: { id: input.requestKey },
      data: { status, error: code },
    });
    await contractActivity(
      tx,
      actor.userId,
      contract,
      `contract.email.${status}`,
    );
    await audit(tx, actor.userId, "contract.email", id, {
      emailId: input.requestKey,
      status,
    });
  });
  return answer(status);
}
