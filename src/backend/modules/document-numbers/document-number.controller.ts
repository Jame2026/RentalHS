import {
  documentNumbersSchema,
  type DocumentNumberSettings,
} from "@/shared/schemas/document-number.schema";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import { loadNumbers, saveNumbers } from "./document-number.repository";

const reply = (body: DocumentNumberSettings) =>
  Response.json(body, { headers: { "Cache-Control": "private, no-store" } });

const sample: DocumentNumberSettings = {
  numbers: [
    { kind: "tenant", prefix: "TN", digits: 4, next: 13 },
    { kind: "contract", prefix: "RC", digits: 4, next: 13 },
    { kind: "invoice", prefix: "INV", digits: 5, next: 25 },
    { kind: "payment", prefix: "PAY", digits: 6, next: 19 },
    { kind: "receipt", prefix: "REC", digits: 6, next: 19 },
  ],
  sample: true,
};

// Only the organization's owner sets its numbering.
async function owner() {
  const { userId, organizationId, ownsOrganization } = await requireAuth();
  if (!organizationId || !ownsOrganization) throw new AppError("FORBIDDEN");
  return { userId, organizationId };
}

export function getDocumentNumbers() {
  return handleRequest(async () => {
    if (application.demo) return reply(sample);
    const { organizationId } = await owner();
    return reply({
      numbers: await loadNumbers(prisma, organizationId),
      sample: false,
    });
  });
}

export function putDocumentNumbers(request: Request) {
  return handleRequest(async () => {
    if (application.demo) throw new AppError("FORBIDDEN");
    const actor = await owner();
    const input = documentNumbersSchema.safeParse(await readJson(request));
    if (!input.success) throw new AppError("INVALID_INPUT");
    return reply({
      numbers: await saveNumbers(prisma, actor, input.data.numbers),
      sample: false,
    });
  });
}
