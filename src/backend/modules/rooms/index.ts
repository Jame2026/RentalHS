import { Prisma } from "@prisma/client";
import { roomSchema } from "@/shared/schemas/room.schema";
import { requirePermission } from "../../guards/require-permission";
import { handleRequest } from "../../errors/error-handler";
import { AppError } from "../../errors/app-error";
import { readJson } from "../../lib/response";
import { application } from "../../config/application";
import { rentals } from "./room.repository";
export function createRoom(request: Request) {
  return handleRequest(async () => {
    await requirePermission("rooms:create", application.propertyId);
    const result = roomSchema.safeParse(await readJson(request));
    if (!result.success) throw new AppError("INVALID_INPUT");
    try {
      const room = await rentals.create(result.data);
      return Response.json(room, { status: 201 });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      )
        throw new AppError("CONFLICT");
      throw error;
    }
  });
}
