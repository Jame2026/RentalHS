import type { z } from "zod";
import { billingQuerySchema } from "@/shared/schemas/billing.schema";
import {
  replaceMeterSchema,
  saveReadingsSchema,
} from "@/shared/schemas/meter-reading.schema";
import { application } from "../../config/application";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import { changeMeter, getMeterReadings, recordReadings } from "./meter.service";

type Context = { params: Promise<{ id: string }> };

const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

// Session first, so signed-out callers get 401 rather than a validation error.
const handle = (run: () => Promise<Response>) =>
  handleRequest(async () => {
    if (!application.demo) await requireAuth();
    return run();
  });

function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError("INVALID_INPUT");
  return result.data;
}

export const readReadings = (request: Request) =>
  handle(async () =>
    json(
      await getMeterReadings(
        parse(
          billingQuerySchema,
          Object.fromEntries(new URL(request.url).searchParams),
        ),
      ),
    ),
  );

export const putReadings = (request: Request) =>
  handle(async () =>
    json(
      await recordReadings(parse(saveReadingsSchema, await readJson(request))),
    ),
  );

export const postReplacement = (request: Request, { params }: Context) =>
  handle(async () =>
    json(
      await changeMeter(
        (await params).id,
        parse(replaceMeterSchema, await readJson(request)),
      ),
      201,
    ),
  );
