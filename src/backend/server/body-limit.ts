import { AppError } from "../errors/app-error.ts";

// Routes anyone can post to take only small JSON, inquiries the smallest. The
// rest allow the largest upload, a 10 MB document, with room to spare.
export function bodyLimit(path: string) {
  if (/^\/api\/v1\/public\/listings\/[^/]+\/inquiries\/?$/i.test(path))
    return 16 * 1024;
  return /^\/api\/(auth|v1\/auth|v1\/public)\//i.test(path)
    ? 64 * 1024
    : 16 * 1024 * 1024;
}

// Stops reading past the limit, even when no length was announced.
export function limitBody(body: ReadableStream<Uint8Array>, limit: number) {
  let size = 0;
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > limit) controller.error(new AppError("INVALID_INPUT"));
        else controller.enqueue(chunk);
      },
    }),
  );
}
