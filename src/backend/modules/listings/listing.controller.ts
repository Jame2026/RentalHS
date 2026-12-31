import type { z } from "zod";
import {
  createListingInquirySchema,
  publicListingsQuerySchema,
  updateListingInquirySchema,
  updateRoomListingSchema,
} from "../../../shared/schemas/listing.schema.ts";
import { AppError } from "../../errors/app-error.ts";
import { handleRequest } from "../../errors/error-handler.ts";
import { requireAuth } from "../../guards/require-auth.ts";
import { clientAddress } from "../../server/request-context.ts";
import { detectType } from "../contracts/contract.documents.ts";
import {
  createInquiry,
  getInquiries,
  getPublicListingSummaries,
  getPublicListingSummary,
  getPublicPhoto,
  limitInquirySender,
  setInquiryStatus,
  updateRoomListing,
} from "./listing.service.ts";

const publicHeaders = { "Cache-Control": "public, max-age=60" };
const privateHeaders = { "Cache-Control": "private, no-store" };

function parse<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new AppError("INVALID_INPUT");
  return result.data;
}

// A body that is not JSON, or runs past the size limit, fails validation.
const readBody = (request: Request): Promise<unknown> =>
  request.json().catch(() => null);

export const getPublicListings = (request: Request) =>
  handleRequest(async () => {
    const raw = Object.fromEntries(new URL(request.url).searchParams);
    const query = parse(publicListingsQuerySchema, raw);
    return Response.json(
      { listings: await getPublicListingSummaries(query) },
      { headers: publicHeaders },
    );
  });

export const getPublicListing = (
  _request: Request,
  context: { params: Promise<{ roomId: string }> },
) =>
  handleRequest(async () => {
    const { roomId } = await context.params;
    return Response.json(
      { listing: await getPublicListingSummary(roomId) },
      { headers: publicHeaders },
    );
  });

export const getPublicListingPhoto = (
  _request: Request,
  context: { params: Promise<{ roomId: string; name: string }> },
) =>
  handleRequest(async () => {
    const { roomId, name } = await context.params;
    const bytes = await getPublicPhoto(roomId, name);
    return new Response(new Uint8Array(bytes), {
      headers: {
        ...publicHeaders,
        "Content-Type": detectType(bytes)?.type ?? "image/jpeg",
        "X-Content-Type-Options": "nosniff",
      },
    });
  });

export const postPublicListingInquiry = (
  request: Request,
  context: { params: Promise<{ roomId: string }> },
) =>
  handleRequest(async () => {
    const { roomId } = await context.params;
    await limitInquirySender(clientAddress() ?? "unknown");
    const input = parse(createListingInquirySchema, await readBody(request));
    return Response.json(
      { inquiry: await createInquiry(roomId, input) },
      { status: 201, headers: privateHeaders },
    );
  });

export const patchRoomListing = (
  request: Request,
  context: { params: Promise<{ id: string }> },
) =>
  handleRequest(async () => {
    const actor = await requireAuth();
    const { id } = await context.params;
    const input = parse(updateRoomListingSchema, await readBody(request));
    return Response.json(
      { room: await updateRoomListing(actor, id, input) },
      { headers: privateHeaders },
    );
  });

export const patchListingInquiry = (
  request: Request,
  context: { params: Promise<{ id: string }> },
) =>
  handleRequest(async () => {
    const actor = await requireAuth();
    const { id } = await context.params;
    const { status } = parse(
      updateListingInquirySchema,
      await readBody(request),
    );
    await setInquiryStatus(actor, id, status);
    return Response.json({ status }, { headers: privateHeaders });
  });

export const getListingInquiries = () =>
  handleRequest(async () => {
    const actor = await requireAuth();
    return Response.json(
      { inquiries: await getInquiries(actor) },
      { headers: privateHeaders },
    );
  });
