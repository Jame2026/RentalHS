import { isIP } from "node:net";

/**
 * A storable IPv4 or IPv6 address, or null. Unwraps IPv4 addresses that
 * Node reports in IPv6 form (::ffff:203.0.113.7) and drops zone IDs.
 */
export function normalizeIp(value: string | null | undefined) {
  if (!value) return null;
  let ip = value.trim().replace(/%.*$/, "");
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  if (mapped) ip = mapped[1];
  return isIP(ip) ? ip.toLowerCase() : null;
}

/**
 * Express's "trust proxy" setting from TRUST_PROXY. The default trusts only
 * a proxy on this machine (the Next.js server), so a client cannot choose its
 * own address with X-Forwarded-For. Set a hop count or the proxy's address
 * when a load balancer sits in front.
 */
export function trustProxySetting(value = process.env.TRUST_PROXY) {
  const setting = value?.trim();
  if (!setting) return "loopback";
  if (/^\d+$/.test(setting)) return Number(setting);
  if (setting === "false") return false;
  return setting;
}
