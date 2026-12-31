import { Readable } from "node:stream";
import type { Request as ExpressRequest, RequestHandler } from "express";
import { NextRequest } from "next/server";
import { requestContext, setClientAddress } from "./request-context";
import { bodyLimit, limitBody } from "./body-limit";

type RouteParams = Record<string, string>;
type WebHandler<P extends RouteParams> = (
  request: Request,
  context: { params: Promise<P> },
) => Promise<Response> | Response;

function toWebRequest(req: ExpressRequest, limit: number): Request {
  const protocol = req.protocol || "http";
  const host = req.get("host") ?? "127.0.0.1:5000";
  const url = new URL(req.originalUrl || req.url, `${protocol}://${host}`);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const item of value) headers.append(key, item);
    } else {
      headers.set(key, value);
    }
  }
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  const init = {
    method: req.method,
    headers,
    ...(hasBody
      ? {
          body: limitBody(
            Readable.toWeb(req) as ReadableStream<Uint8Array>,
            limit,
          ),
          duplex: "half" as const,
        }
      : {}),
  };
  return new NextRequest(url, init);
}

export function adapt<P extends RouteParams>(
  handler: WebHandler<P>,
): RequestHandler {
  return async (req, res, next) => {
    try {
      const path = req.originalUrl.split("?")[0];
      // One limit, from the path Express routed on.
      const limit = bodyLimit(path);
      if (Number(req.headers["content-length"]) > limit) {
        res.status(413).json({ error: "INVALID_INPUT" });
        return;
      }
      const webReq = toWebRequest(req, limit);
      setClientAddress(webReq, req.ip);
      const params: RouteParams = {};
      for (const [key, value] of Object.entries(req.params)) {
        params[key] = Array.isArray(value) ? value.join("/") : String(value);
      }
      const response = await requestContext.run(webReq, () =>
        // The route path decides which names exist, so it must match P.
        handler(webReq, { params: Promise.resolve(params as P) }),
      );
      res.status(response.status);
      const setCookies = response.headers.getSetCookie?.() ?? [];
      response.headers.forEach((value, key) => {
        if (key.toLowerCase() === "set-cookie") return;
        res.setHeader(key, value);
      });
      if (setCookies.length > 0) {
        res.setHeader("set-cookie", setCookies);
      }
      if (response.body === null) {
        res.end();
        return;
      }
      if (
        response.headers
          .get("content-type")
          ?.startsWith(
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          )
      ) {
        const { pipeline } = await import("node:stream/promises");
        await pipeline(
          Readable.fromWeb(
            response.body as import("node:stream/web").ReadableStream<Uint8Array>,
          ),
          res,
        );
        return;
      }
      const buffer = Buffer.from(await response.arrayBuffer());
      res.end(buffer);
    } catch (error) {
      next(error);
    }
  };
}
