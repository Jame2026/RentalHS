import {
  fallbackSlideImage,
  loginPageSchema,
  type LoginPageAdmin,
  type LoginPageSettings,
} from "@/shared/schemas/login-page.schema";

/** Applies a change to every picture in the settings. */
function mapImages(
  settings: LoginPageSettings,
  change: (image: string) => string,
): LoginPageSettings {
  return {
    ...settings,
    slides: settings.slides.map((slide) => ({
      ...slide,
      image: change(slide.image),
    })),
    logo: settings.logo && change(settings.logo),
    logoLight: settings.logoLight && change(settings.logoLight),
  };
}

const isPending = (image: string) => image.startsWith("blob:");

/** Paths of the settings that cannot be saved, such as "slides.0.title.en". */
export function findProblems(draft: LoginPageSettings): string[] {
  // Pictures waiting for upload were checked when they were chosen.
  const parsed = loginPageSchema.safeParse(
    mapImages(draft, (image) =>
      isPending(image) ? fallbackSlideImage : image,
    ),
  );
  return parsed.success
    ? []
    : parsed.error.issues.map((issue) => issue.path.join("."));
}

/** Uploads new pictures, so the settings hold only addresses to save. */
export async function uploadPending(
  draft: LoginPageSettings,
): Promise<LoginPageSettings> {
  const uploaded = new Map<string, string>();
  mapImages(draft, (image) => {
    if (isPending(image)) uploaded.set(image, "");
    return image;
  });
  for (const url of uploaded.keys()) {
    const file = await (await fetch(url)).blob();
    const response = await fetch("/api/v1/login-page/images", {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: file,
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    const { image } = (await response.json()) as { image: string };
    uploaded.set(url, image);
  }
  return mapImages(draft, (image) => uploaded.get(image) ?? image);
}

/** Publishes the settings, or returns "conflict" when they changed meanwhile. */
export async function publish(
  settings: LoginPageSettings,
): Promise<LoginPageSettings | "conflict"> {
  const response = await fetch("/api/v1/login-page/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(settings),
  });
  if (response.status === 409) return "conflict";
  if (!response.ok) throw new Error("HTTP " + response.status);
  return withoutSample(await response.json());
}

export function withoutSample({
  sample,
  ...settings
}: LoginPageAdmin): LoginPageSettings {
  void sample;
  return settings;
}
