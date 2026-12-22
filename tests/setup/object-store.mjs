import { createServer } from "node:http";

// The few S3 calls the application makes, kept in memory. Like the real
// bucket, it serves only public/ to callers without a signature.
export async function objectStore() {
  const bucket = "test";
  const objects = new Map();
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const key = decodeURIComponent(
      new URL(request.url, "http://x").pathname,
    ).slice(bucket.length + 2);
    const send = (status, body, type = "application/xml") =>
      response
        .writeHead(status, { "Content-Type": type, ETag: '"x"' })
        .end(body);
    const error = (status, code) =>
      send(status, `<Error><Code>${code}</Code></Error>`);
    const read = request.method === "GET" && key.startsWith("public/");
    if (!request.headers.authorization && !read)
      return error(403, "AccessDenied");
    if (request.method === "PUT") {
      const source = request.headers["x-amz-copy-source"];
      if (source) {
        const from = decodeURIComponent(source).slice(bucket.length + 2);
        if (!objects.has(from)) return error(404, "NoSuchKey");
        objects.set(key, objects.get(from));
        return send(
          200,
          "<CopyObjectResult><ETag>x</ETag><LastModified>2026-01-01T00:00:00Z</LastModified></CopyObjectResult>",
        );
      }
      objects.set(key, {
        body: Buffer.concat(chunks),
        type: request.headers["content-type"],
      });
      return send(200);
    }
    if (request.method === "DELETE") {
      objects.delete(key);
      return send(204);
    }
    const found = objects.get(key);
    return found ? send(200, found.body, found.type) : error(404, "NoSuchKey");
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const endpoint = "http://127.0.0.1:" + server.address().port;
  return {
    server,
    objects,
    env: {
      MINIO_ENDPOINT: endpoint,
      MINIO_PUBLIC_URL: `${endpoint}/${bucket}`,
      MINIO_BUCKET: bucket,
      MINIO_REGION: "us-east-1",
      MINIO_ACCESS_KEY: "test",
      MINIO_SECRET_KEY: "synthetic-secret",
    },
  };
}
