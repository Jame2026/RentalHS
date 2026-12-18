import { z } from "zod";

export function recoveryDelivery() {
  const endpoint = z.url().safeParse(process.env.RECOVERY_DELIVERY_URL);
  const key = process.env.RECOVERY_DELIVERY_SECRET;
  if (!endpoint.success || !key) return null;
  const url = new URL(endpoint.data);
  if (
    url.username ||
    url.password ||
    !(
      url.protocol === "https:" ||
      (url.protocol === "http:" && url.hostname === "127.0.0.1")
    )
  )
    return null;
  return async (email: string, token: string, expires: Date) => {
    const response = await fetch(url, {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + key,
      },
      body: JSON.stringify({ email, token, expires }),
    });
    if (!response.ok) throw Error("Recovery delivery failed");
  };
}
