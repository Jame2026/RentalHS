import { AppError } from "../errors/app-error";
export async function readJson(request: Request): Promise<unknown> {
  const mime = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (mime !== "application/json") throw new AppError("UNSUPPORTED_MEDIA");
  try {
    return await request.json();
  } catch {
    throw new AppError("INVALID_INPUT");
  }
}
export function noContent() {
  return new Response(null, { status: 204 });
}
