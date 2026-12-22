// The language of links in emails: the one the visitor is using.
export const requestLocale = (request: Request) =>
  /(?:^|;\s*)locale=(en|km)(?:;|$)/.exec(
    request.headers.get("cookie") ?? "",
  )?.[1] ?? "en";
