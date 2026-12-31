import { z } from "zod";

export const maxHomepageImageBytes = 5 * 1024 * 1024;
export const homepageImageTypes = ["image/jpeg", "image/png", "image/webp"];
export const homepageImagePath = "/api/v1/homepage/images/";

const safeUrlOrPath = z
  .string()
  .trim()
  .max(2000)
  .refine((value) => {
    if (/^\/[a-zA-Z0-9/_.-]*$/.test(value)) return true;
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  });

export const homepageServiceSchema = z.strictObject({
  title: z.string().trim().min(1).max(60),
  description: z.string().trim().min(1).max(160),
});

export const homepageSettingsSchema = z.strictObject({
  version: z.number().int().min(0),
  heroTitleLine1: z.string().trim().min(1).max(60),
  heroTitleLine2: z.string().trim().min(1).max(60),
  heroSubtitle: z.string().trim().min(1).max(200),
  heroCtaLabel: z.string().trim().min(1).max(50),
  heroImage: safeUrlOrPath,
  searchButtonLabel: z.string().trim().min(1).max(50),
  popularTitle: z.string().trim().min(1).max(80),
  viewAllLabel: z.string().trim().min(1).max(50),
  listPropertyHref: safeUrlOrPath,
  useLiveListings: z.boolean(),
  services: z.array(homepageServiceSchema).length(4),
});

export type HomepageSettings = z.infer<typeof homepageSettingsSchema>;
export type HomepageAdmin = HomepageSettings & { sample: boolean };

export const homepageDefaults: HomepageSettings = {
  version: 0,
  heroTitleLine1: "Find Your",
  heroTitleLine2: "Perfect Home",
  heroSubtitle:
    "Discover beautiful and affordable rental properties in the best locations.",
  heroCtaLabel: "Explore Properties",
  heroImage: "/images/hero.jpg",
  searchButtonLabel: "Search Properties",
  popularTitle: "Popular Rentals",
  viewAllLabel: "View All Properties",
  listPropertyHref: "/en/listings",
  useLiveListings: true,
  services: [
    {
      title: "Verified Properties",
      description: "Every listing is checked before it goes live.",
    },
    {
      title: "Secure Payments",
      description: "Pay rent and deposits safely.",
    },
    {
      title: "24/7 Support",
      description: "Reach our team whenever you need help.",
    },
    {
      title: "Easy Process",
      description: "Clear steps from viewing to signing.",
    },
  ],
};

export function readHomepageSettings(raw: unknown): HomepageSettings {
  const parsed = homepageSettingsSchema.safeParse(raw);
  return parsed.success ? parsed.data : homepageDefaults;
}
