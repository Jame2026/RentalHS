import { Prisma } from "@prisma/client";
import { rentalSchema } from "@/shared/rental";
import { requirePermission } from "../../guards/require-permission";
import { handleRequest } from "../../errors/error-handler";
import { AppError } from "../../errors/app-error";
import { readJson } from "../../lib/response";
import { prisma } from "../../database/prisma";
export function createRoom(request: Request) {
  return handleRequest(async () => {
    await requirePermission("rooms:create");
    const result = rentalSchema.safeParse(await readJson(request));
    if (!result.success) throw new AppError("INVALID_INPUT");
    try {
      const room = await prisma.rental.create({ data: result.data });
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
