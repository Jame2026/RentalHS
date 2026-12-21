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
// A JSON body, or a form with the same JSON in "data" and an optional photo.
export async function readWithPhoto(request: Request, maxBytes: number) {
  const mime = request.headers.get("content-type") ?? "";
  if (!mime.toLowerCase().startsWith("multipart/form-data"))
    return { data: await readJson(request), photo: null };
  const length = Number(request.headers.get("content-length"));
  // Refuse before reading, so an oversized body is never held in memory.
  if (!length || length > maxBytes + 64 * 1024)
    throw new AppError("INVALID_INPUT");
  try {
    const form = await request.formData();
    const file = form.get("photo");
    return {
      data: JSON.parse(String(form.get("data"))) as unknown,
      photo:
        file instanceof File ? new Uint8Array(await file.arrayBuffer()) : null,
    };
  } catch {
    throw new AppError("INVALID_INPUT");
  }
}
export function noContent() {
  return new Response(null, { status: 204 });
}
