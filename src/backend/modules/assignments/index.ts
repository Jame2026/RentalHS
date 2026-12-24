import type { z } from "zod";
import {
  assignmentHistorySchema,
  assignmentQuerySchema,
  moveInSchema,
  transferPreviewSchema,
  transferSchema,
  type AssignmentHistoryQuery,
} from "@/shared/schemas/room-assignment.schema";
import type {
  AssignmentHistory,
  AssignmentProperty,
  RoomAssignmentsView,
} from "@/shared/types/room-assignment.types";
import { localDate } from "@/shared/utils/date";
import { authorize, permittedProperties } from "../../auth/authorize";
import { application } from "../../config/application";
import { prisma } from "../../database/prisma";
import { AppError } from "../../errors/app-error";
import { handleRequest } from "../../errors/error-handler";
import { requireAuth } from "../../guards/require-auth";
import { readJson } from "../../lib/response";
import { startDueRenewals } from "../contracts/contract.rollover";
import { unassignedTenants } from "../tenants/person.repository";
import { moveIn } from "./assignment.move-in";
import {
  assignmentHistory,
  assignmentProperties,
  assignmentRooms,
  historyPageSize,
  waterIsMetered,
} from "./assignment.repository";
import { sampleAssignments } from "./assignment.sample";
import { previewTransfer, transferRoom } from "./assignment.transfer";

type Context = { params: Promise<{ id: string }> };

const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError("INVALID_INPUT");
  return result.data;
}

const query = (request: Request) =>
  Object.fromEntries(new URL(request.url).searchParams);

// The property asked for, or the first one the user may see.
async function choose(wanted: string | undefined) {
  const actor = await requireAuth();
  const allowed = permittedProperties(actor, "rooms:read").filter((id) =>
    authorize(actor, "tenants:read", id),
  );
  if (!allowed.length) throw new AppError("FORBIDDEN");
  const properties = await assignmentProperties(prisma, allowed);
  const property: AssignmentProperty | null = wanted
    ? (properties.find((row) => row.id === wanted) ?? null)
    : (properties[0] ?? null);
  if (wanted && !property) throw new AppError("NOT_FOUND");
  return { actor, properties, property };
}

export const getAssignments = (request: Request) =>
  handleRequest(async () => {
    if (application.demo) return json(sampleAssignments());
    const { propertyId } = parse(assignmentQuerySchema, query(request));
    const { actor, properties, property } = await choose(propertyId);
    const today = localDate();
    const view: RoomAssignmentsView = {
      viewerId: actor.userId,
      properties,
      property,
      today,
      rooms: [],
      history: [],
      waiting: [],
      can: { manage: false, contracts: false },
      sample: false,
    };
    if (!property) return json(view);
    await startDueRenewals(prisma);
    const { id } = property;
    const contracts = authorize(actor, "contracts:read", id);
    const manage =
      authorize(actor, "contracts:manage", id) &&
      authorize(actor, "payments:record", id);
    const [rooms, history, waiting] = await Promise.all([
      assignmentRooms(prisma, id, today, contracts),
      assignmentHistory(prisma, id, { page: 1 }, 5),
      manage ? unassignedTenants(prisma, [id]) : [],
    ]);
    return json({
      ...view,
      rooms,
      history: history.rows,
      waiting,
      can: { manage, contracts },
    } satisfies RoomAssignmentsView);
  });

export const getAssignmentHistory = (request: Request) =>
  handleRequest(async () => {
    const { propertyId, ...filters }: AssignmentHistoryQuery = parse(
      assignmentHistorySchema,
      query(request),
    );
    const paging = { page: filters.page, limit: historyPageSize };
    if (application.demo) {
      const { properties, property, history } = sampleAssignments();
      return json({
        properties,
        property,
        rows: history,
        ...paging,
        total: history.length,
      } satisfies AssignmentHistory);
    }
    const { properties, property } = await choose(propertyId);
    const found = property
      ? await assignmentHistory(prisma, property.id, filters)
      : { rows: [], total: 0 };
    return json({
      properties,
      property,
      ...paging,
      ...found,
    } satisfies AssignmentHistory);
  });


async function manager() {
  if (application.demo) throw new AppError("FORBIDDEN");
  const actor = await requireAuth();
  const propertyIds = permittedProperties(actor, "contracts:manage").filter(
    (id) => authorize(actor, "payments:record", id),
  );
  if (!propertyIds.length) throw new AppError("FORBIDDEN");
  return { userId: actor.userId, propertyIds };
}

async function checkFirstReadings(
  propertyIds: string[],
  input: { roomId: string; electricity: string; water: string },
) {
  const room = await prisma.room.findFirst({
    where: { id: input.roomId, floor: { propertyId: { in: propertyIds } } },
    select: { floor: { select: { propertyId: true } } },
  });
  if (!room) throw new AppError("NOT_FOUND");
  const { propertyId } = room.floor;
  if (
    !input.electricity ||
    (!input.water && (await waterIsMetered(prisma, propertyId, localDate())))
  )
    throw new AppError("INVALID_INPUT");
}

export const postMoveIn = (request: Request) =>
  handleRequest(async () => {
    const actor = await manager();
    const input = parse(moveInSchema, await readJson(request));
    await checkFirstReadings(actor.propertyIds, input);
    return json(await moveIn(prisma, actor, input), 201);
  });

export const postTransferPreview = (request: Request, { params }: Context) =>
  handleRequest(async () => {
    const actor = await manager();
    const input = parse(transferPreviewSchema, await readJson(request));
    return json(await previewTransfer(prisma, actor, (await params).id, input));
  });

export const postTransfer = (request: Request, { params }: Context) =>
  handleRequest(async () => {
    const actor = await manager();
    const input = parse(transferSchema, await readJson(request));
    await checkFirstReadings(actor.propertyIds, input);
    return json(
      await transferRoom(prisma, actor, (await params).id, input),
      201,
    );
  });
