import { BrandMark } from "@/frontend/components/ui/BrandMark";
import { systemName } from "@/shared/constants/brand";
import type { LoginPageSettings } from "@/shared/schemas/login-page.schema";

/** The logo and name, or the uploaded logo: dark on the form, light on the pictures. */
export function BrandLogo({
  settings,
  light = false,
}: {
  settings: Pick<LoginPageSettings, "logo" | "logoLight">;
  light?: boolean;
}) {
  const image = light ? (settings.logoLight ?? settings.logo) : settings.logo;
  if (!image)
    return (
      <span
        className={`grid justify-items-center gap-2 self-start justify-self-center ${light ? "text-white" : "text-black"}`}
      >
        <BrandMark className="h-9 w-auto" />
        <span className="text-sm font-bold tracking-wide whitespace-nowrap uppercase">
          {systemName}
        </span>
      </span>
    );
  // A dark logo turns white on the pictures unless a light one is set.
  const whiten = light && !settings.logoLight;
  return (
    // Any https address is allowed, which next/image would need to know early.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={image}
      alt=""
      referrerPolicy="no-referrer"
      className={`h-10 w-auto max-w-44 self-start justify-self-center object-contain ${whiten ? "brightness-0 invert" : ""}`}
    />
  );
}
