import createMiddleware from "next-intl/middleware";
import { NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { pathHeader } from "./shared/constants/headers";

const localize = createMiddleware(routing);

// Layouts do not know the address they are drawn for, so it is passed on.
export default function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(pathHeader, request.nextUrl.pathname);
  return localize(new NextRequest(request, { headers }));
}
export const config = { matcher: ["/en/:path*", "/km/:path*"] };
