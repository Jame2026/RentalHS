import { Readable } from "node:stream";
import type { Request as ExpressRequest, RequestHandler } from "express";
import { NextRequest } from "next/server";
import { requestContext, setClientAddress } from "./request-context";

type WebHandler =
  | (() => Promise<Response> | Response)
  | ((request: Request) => Promise<Response> | Response)
  | ((
      request: Request,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      context: { params: Promise<any> },
    ) => Promise<Response> | Response);

function toWebRequest(req: ExpressRequest): Request {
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
          body: Readable.toWeb(req) as ReadableStream<Uint8Array>,
          duplex: "half" as const,
        }
      : {}),
  };
  return new NextRequest(url, init);
}

// Adapts a standard Web Request/Response handler to Express while keeping
// headers, cookies, streaming bodies, and route params intact.
export function adapt(handler: WebHandler): RequestHandler {
  return async (req, res, next) => {
    try {
      const webReq = toWebRequest(req);
      setClientAddress(webReq, req.ip);
      const params: Record<string, string> = {};
      for (const [key, value] of Object.entries(req.params)) {
        params[key] = Array.isArray(value) ? value.join("/") : String(value);
      }
      const response = await requestContext.run(webReq, () =>
        handler(webReq, { params: Promise.resolve(params) }),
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
