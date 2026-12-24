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
  const { data, files } = await readWithFiles(request, maxBytes);
  return { data, photo: files("photo")[0] ?? null };
}
// The same with any number of files. maxBytes covers all of them together.
export async function readWithFiles(request: Request, maxBytes: number) {
  const mime = request.headers.get("content-type") ?? "";
  if (!mime.toLowerCase().startsWith("multipart/form-data"))
    return {
      data: await readJson(request),
      files: (): Uint8Array[] => [],
    };
  const length = Number(request.headers.get("content-length"));
  // Refuse before reading, so an oversized body is never held in memory.
  if (!length || length > maxBytes + 64 * 1024)
    throw new AppError("INVALID_INPUT");
  try {
    const form = await request.formData();
    const found = new Map<string, Uint8Array[]>();
    for (const [name, value] of form)
      if (value instanceof File)
        found.set(name, [
          ...(found.get(name) ?? []),
          new Uint8Array(await value.arrayBuffer()),
        ]);
    return {
      data: JSON.parse(String(form.get("data"))) as unknown,
      files: (name: string) => found.get(name) ?? [],
    };
  } catch {
    throw new AppError("INVALID_INPUT");
  }
}
export function noContent() {
  return new Response(null, { status: 204 });
}
