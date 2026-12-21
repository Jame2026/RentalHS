import type { z } from "zod";
import {
  applyDepositSchema,
  depositQuerySchema,
  depositReasonSchema,
  forfeitDepositSchema,
  recordDepositSchema,
  refundDepositSchema,
} from "@/shared/schemas/deposit.schema";
import type { DepositActionResult } from "@/shared/types/deposit.types";
import { application } from "../../config/application";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import {
  createDeposit,
  createReversal,
  createSettlement,
  getDeposit,
  getDepositContracts,
  getDeposits,
} from "./deposit.service";

type Context = { params: Promise<{ id: string }> };
type TransactionContext = {
  params: Promise<{ id: string; transactionId: string }>;
};

const headers = { "Cache-Control": "no-store" };
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers });
const saved = (result: DepositActionResult) =>
  json(result, result.duplicate || result.sample ? 200 : 201);

// Session first, so signed-out callers get 401 rather than a validation error.
const handle = (run: () => Promise<Response>) =>
  handleRequest(async () => {
    if (!application.demo) await requireAuth();
    return run();
  });

function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError("INVALID_INPUT");
  return result.data;
}

export const listDepositsRoute = (request: Request) =>
  handle(async () => {
    const params = new URL(request.url).searchParams;
    const query = Object.fromEntries([...params].filter(([, value]) => value));
    return json(await getDeposits(parse(depositQuerySchema, query)));
  });

export const listDepositContracts = () =>
  handle(async () => json(await getDepositContracts()));

export const readDeposit = (_request: Request, { params }: Context) =>
  handle(async () => json(await getDeposit((await params).id)));

export const postDepositRecord = (request: Request) =>
  handle(async () =>
    saved(
      await createDeposit(parse(recordDepositSchema, await readJson(request))),
    ),
  );

export const applyDeposit = (request: Request, { params }: Context) =>
  handle(async () => {
    const input = parse(applyDepositSchema, await readJson(request));
    return saved(
      await createSettlement((await params).id, { type: "applied", ...input }),
    );
  });

export const refundDeposit = (request: Request, { params }: Context) =>
  handle(async () => {
    const input = parse(refundDepositSchema, await readJson(request));
    return saved(
      await createSettlement((await params).id, { type: "refunded", ...input }),
    );
  });

export const forfeitDeposit = (request: Request, { params }: Context) =>
  handle(async () => {
    const input = parse(forfeitDepositSchema, await readJson(request));
    return saved(
      await createSettlement((await params).id, {
        type: "forfeited",
        ...input,
      }),
    );
  });

export const voidDeposit = (request: Request, { params }: Context) =>
  handle(async () => {
    const input = parse(depositReasonSchema, await readJson(request));
    return saved(
      await createSettlement((await params).id, { type: "voided", ...input }),
    );
  });

export const reverseDepositTransaction = (
  request: Request,
  { params }: TransactionContext,
) =>
  handle(async () => {
    const input = parse(depositReasonSchema, await readJson(request));
    const { id, transactionId } = await params;
    return saved(await createReversal(id, transactionId, input));
  });
