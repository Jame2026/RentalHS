import { z } from "zod";
import {
  maxUserPhotoBytes,
  userInputSchema,
  userListQuerySchema,
} from "@/shared/schemas/user-admin.schema";
import { idSchema } from "@/shared/utils/validation";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { noContent, readWithPhoto } from "../../lib/response";
import {
  createUser,
  resendInvitation,
  sendPasswordReset,
  setUserActive,
  updateUser,
  userPhoto,
} from "./user.actions";
import { canOpenUsers } from "./user.policy";
import { listUsers, loadAdminActor, userDetail } from "./user.repository";

type Context = { params: Promise<{ id: string }> };

// Responses carry no password hashes, tokens or links, except a one-time
// link returned when email is not set up.
const headers = { "Cache-Control": "private, no-store" };
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers });

const userUpdateSchema = userInputSchema.extend({
  removePhoto: z.boolean().optional(),
});

// Only Super Admins and organization owners reach any of these routes.
async function administrator() {
  if (application.demo) throw new AppError("FORBIDDEN");
  const actor = await loadAdminActor(prisma, await requireAuth());
  if (!canOpenUsers(actor)) throw new AppError("FORBIDDEN");
  return actor;
}

function parse<T>(schema: z.ZodType<T>, data: unknown) {
  const result = schema.safeParse(data);
  if (!result.success) throw new AppError("INVALID_INPUT");
  return result.data;
}

const idOf = async ({ params }: Context) => parse(idSchema, (await params).id);

// The language of links in emails: the administrator's current one.
const localeOf = (request: Request) =>
  /(?:^|;\s*)locale=(en|km)(?:;|$)/.exec(
    request.headers.get("cookie") ?? "",
  )?.[1] ?? "en";

export function getUsers(request: Request) {
  return handleRequest(async () => {
    const actor = await administrator();
    const query = userListQuerySchema.parse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    return json(await listUsers(prisma, actor, query));
  });
}

export function postUser(request: Request) {
  return handleRequest(async () => {
    const actor = await administrator();
    const { data, photo } = await readWithPhoto(request, maxUserPhotoBytes);
    const input = parse(userInputSchema, data);
    const result = await createUser(prisma, actor, input, {
      locale: localeOf(request),
      photo,
    });
    return json(result, 201);
  });
}

export function getUser(_request: Request, context: Context) {
  return handleRequest(async () => {
    const actor = await administrator();
    return json(await userDetail(prisma, actor, await idOf(context)));
  });
}

export function patchUser(request: Request, context: Context) {
  return handleRequest(async () => {
    const actor = await administrator();
    const id = await idOf(context);
    const { data, photo } = await readWithPhoto(request, maxUserPhotoBytes);
    const input = parse(userUpdateSchema, data);
    return json(
      await updateUser(prisma, actor, id, input, {
        locale: localeOf(request),
        photo,
      }),
    );
  });
}

const status = (active: boolean) => (_request: Request, context: Context) =>
  handleRequest(async () => {
    const actor = await administrator();
    await setUserActive(prisma, actor, await idOf(context), active);
    return noContent();
  });
export const activateUser = status(true);
export const deactivateUser = status(false);

export function postInvitation(request: Request, context: Context) {
  return handleRequest(async () => {
    const actor = await administrator();
    const id = await idOf(context);
    return json({
      delivery: await resendInvitation(prisma, actor, id, localeOf(request)),
    });
  });
}

export function postPasswordReset(request: Request, context: Context) {
  return handleRequest(async () => {
    const actor = await administrator();
    const id = await idOf(context);
    return json({
      delivery: await sendPasswordReset(prisma, actor, id, localeOf(request)),
    });
  });
}

export function getUserPhoto(_request: Request, context: Context) {
  return handleRequest(async () => {
    const actor = await administrator();
    const { bytes, type } = await userPhoto(prisma, actor, await idOf(context));
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...headers,
        "Content-Type": type,
        "X-Content-Type-Options": "nosniff",
      },
    });
  });
}
