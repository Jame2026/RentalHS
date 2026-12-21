import Image from "next/image";
import { UserIcon } from "@/frontend/lib/icons";

// The saved photo. The version makes the browser fetch a replaced one.
export const photoUrl = (tenantId: string, version = "") =>
  `/api/v1/tenants/photos/${encodeURIComponent(tenantId)}?v=${encodeURIComponent(version)}`;

// Decorative: the tenant's name is always written beside it.
export function TenantPhoto({
  src,
  className = "size-20",
}: {
  src: string | null;
  className?: string;
}) {
  return (
    <span
      className={`grid shrink-0 place-items-center overflow-hidden rounded-full border-4 border-base-100 bg-tint-primary text-primary-text ring-1 ring-base-300 ${className}`}
    >
      {src ? (
        <Image
          unoptimized
          src={src}
          alt=""
          width={80}
          height={80}
          className="size-full object-cover"
        />
      ) : (
        <UserIcon aria-hidden="true" className="size-1/2" />
      )}
    </span>
  );
}
