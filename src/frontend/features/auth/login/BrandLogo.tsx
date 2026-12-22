import type { LoginPageSettings } from "@/shared/schemas/login-page.schema";

/** The brand mark: dark on the form, light on the pictures. */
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
      <svg
        viewBox="0 0 64 34"
        aria-hidden="true"
        className={`h-8 w-auto self-start justify-self-center ${light ? "text-white" : "text-black"}`}
        fill="none"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinejoin="bevel"
      >
        <path d="M4 32 24 5l15 21M27 32l14-18 14 18M36 32h22" />
      </svg>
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
