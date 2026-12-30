import {
  agreementDraftInputSchema,
  createContractAgreementSchema,
  updateAgreementTenantSchema,
  updateContractAgreementSchema,
} from "@/shared/schemas/agreement.schema";
import { maxDocumentBytes } from "@/shared/schemas/contract.schema";
import { idSchema } from "@/shared/utils/validation";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import {
  createContractAgreement,
  deleteContractAgreement,
  getAgreementTemplates,
  getContractAgreement,
  openSignedAgreementFile,
  publishAgreementDraft,
  refreshContractAgreement,
  renderContractAgreementDoc,
  renderContractAgreementPdf,
  saveAgreementDraft,
  updateContractAgreement,
  updateContractAgreementTenant,
  uploadSignedAgreementFile,
} from "./agreement.service";

type Context = { params: Promise<{ id: string }> };

const headers = { "Cache-Control": "private, no-store" };
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers });

async function readId(context: Context) {
  const parsed = idSchema.safeParse((await context.params).id);
  if (!parsed.success) throw new AppError("INVALID_INPUT");
  return parsed.data;
}

export function readAgreementTemplates() {
  return handleRequest(async () => json(await getAgreementTemplates()));
}

export function putAgreementDraft(request: Request) {
  return handleRequest(async () => {
    const raw = await request.json().catch(() => null);
    const parsed = agreementDraftInputSchema.safeParse(raw);
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    return json(await saveAgreementDraft(parsed.data));
  });
}

export function postPublishAgreementTemplate() {
  return handleRequest(async () => json(await publishAgreementDraft(), 201));
}

export function readContractAgreement(_request: Request, context: Context) {
  return handleRequest(async () =>
    json(await getContractAgreement(await readId(context))),
  );
}

export function postContractAgreement(request: Request, context: Context) {
  return handleRequest(async () => {
    const raw = await request.json().catch(() => ({}));
    const parsed = createContractAgreementSchema.safeParse(raw);
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    return json(
      await createContractAgreement(await readId(context), parsed.data),
      201,
    );
  });
}

export function patchContractAgreement(request: Request, context: Context) {
  return handleRequest(async () => {
    const raw = await request.json().catch(() => null);
    const parsed = updateContractAgreementSchema.safeParse(raw);
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    return json(
      await updateContractAgreement(await readId(context), parsed.data),
    );
  });
}

export function postSignedAgreementFile(request: Request, context: Context) {
  return handleRequest(async () => {
    const id = await readId(context);
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0 || file.size > maxDocumentBytes)
      throw new AppError("INVALID_INPUT");
    const bytes = new Uint8Array(await file.arrayBuffer());
    return json(await uploadSignedAgreementFile(id, bytes), 201);
  });
}

export function readSignedAgreementFile(request: Request, context: Context) {
  return handleRequest(async () => {
    const id = await readId(context);
    const key = new URL(request.url).searchParams.get("key") ?? "";
    if (!key) throw new AppError("INVALID_INPUT");
    const { bytes, type } = await openSignedAgreementFile(id, key);
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...headers,
        "Content-Type": type,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}

export function removeContractAgreement(_request: Request, context: Context) {
  return handleRequest(async () =>
    json(await deleteContractAgreement(await readId(context))),
  );
}

export function postRefreshContractAgreement(
  _request: Request,
  context: Context,
) {
  return handleRequest(async () =>
    json(await refreshContractAgreement(await readId(context))),
  );
}

export function patchContractAgreementTenant(
  request: Request,
  context: Context,
) {
  return handleRequest(async () => {
    const raw = await request.json().catch(() => null);
    const parsed = updateAgreementTenantSchema.safeParse(raw);
    if (!parsed.success) throw new AppError("INVALID_INPUT");
    return json(
      await updateContractAgreementTenant(await readId(context), parsed.data),
    );
  });
}

export function readContractAgreementDoc(
  request: Request,
  context: Context,
) {
  return handleRequest(async () => {
    const lang = new URL(request.url).searchParams.get("language");
    const language = lang === "en" ? "en" : "km";
    const file = await renderContractAgreementDoc(
      await readId(context),
      language,
    );
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        ...headers,
        "Content-Type": "application/msword; charset=utf-8",
        "Content-Disposition": `attachment; filename="${file.name}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}

export function readContractAgreementPdf(
  request: Request,
  context: Context,
) {
  return handleRequest(async () => {
    const lang = new URL(request.url).searchParams.get("language");
    const language = lang === "en" ? "en" : "km";
    const file = await renderContractAgreementPdf(
      await readId(context),
      language,
    );
    return new Response(new Uint8Array(file.bytes), {
      headers: {
        ...headers,
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${file.name}"`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
