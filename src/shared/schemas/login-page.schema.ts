import { z } from "zod";

export const maxSlides = 10;
export const maxLoginImageBytes = 5 * 1024 * 1024;
export const loginImageTypes = ["image/jpeg", "image/png", "image/webp"];
export const loginImagePath = "/api/v1/login-page/images/";
export const fallbackSlideImage = "/login/fallback.svg";

const uploadPattern =
  /^\/api\/v1\/login-page\/images\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

export const uploadedImageId = (image: string | null) =>
  image?.match(uploadPattern)?.[1] ?? null;

function isExternalImage(value: string) {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password;
}

const imageSchema = z
  .string()
  .trim()
  .max(2000)
  .refine(
    (value) =>
      /^\/login\/[a-z0-9-]+\.(svg|jpg|png|webp)$/.test(value) ||
      uploadedImageId(value) !== null ||
      isExternalImage(value),
  );

const text = (max: number) =>
  z.strictObject({
    en: z.string().trim().min(1).max(max),
    km: z.string().trim().max(max),
  });
export type LocalizedText = { en: string; km: string };

const color = z.string().regex(/^#[0-9a-f]{6}$/i);

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

export const loginTextColor = "#1c1917";

export const authPages = ["signin", "signup"] as const;
export type AuthPage = (typeof authPages)[number];

export const slideSchema = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9-]{1,64}$/),
  image: imageSchema,
  title: text(60),
  description: text(160),
  enabled: z.boolean(),
  // Settings saved before this choice existed show every slide on both.
  showOn: z.enum(["both", ...authPages]).default("both"),
});
export type LoginSlide = z.infer<typeof slideSchema>;

export const loginPageSchema = z
  .strictObject({
    version: z.number().int().min(0),
    slides: z.array(slideSchema).min(1).max(maxSlides),
    autoplaySeconds: z.number().min(2).max(60),
    transitionMs: z.number().int().min(0).max(3000),
    logo: imageSchema.nullable(),
    logoLight: imageSchema.nullable(),
    heading: text(40),
    subtitle: text(100),
    colors: z.strictObject({
      primary: color,
      background: color,
      panel: color,
    }),
    showGoogle: z.boolean(),
    showApple: z.boolean(),
  })
  .superRefine((value, context) => {
    const issue = (path: (string | number)[]) =>
      context.addIssue({ code: "custom", path, message: "invalid" });
    if (authPages.some((page) => !slidesFor(value, page).length))
      issue(["slides"]);
    if (new Set(value.slides.map((s) => s.id)).size !== value.slides.length)
      issue(["slides"]);
    const { primary, panel } = value.colors;
    if (color.safeParse(primary).success && color.safeParse(panel).success) {
      if (contrast(panel, loginTextColor) < 7) issue(["colors", "panel"]);
      else if (contrast(primary, panel) < 4.5) issue(["colors", "primary"]);
    }
  });
export type LoginPageSettings = z.infer<typeof loginPageSchema>;

export type SocialProvider = "google" | "apple" | "github";
export type PublicLoginPage = LoginPageSettings & {
  providers: Record<SocialProvider, boolean>;
  signUp: boolean;
};
export type LoginPageAdmin = LoginPageSettings & { sample: boolean };

export const localized = (value: LocalizedText, locale: string) =>
  (locale === "km" && value.km) || value.en;

export const enabledSlides = ({ slides }: { slides: LoginSlide[] }) =>
  slides.filter((slide) => slide.enabled);

/** The slides a visitor sees on this page. */
export function slidesFor(settings: { slides: LoginSlide[] }, page: AuthPage) {
  return enabledSlides(settings).filter(
    ({ showOn }) => showOn === "both" || showOn === page,
  );
}

export function readLoginPage(value: unknown): LoginPageSettings {
  const parsed = loginPageSchema.safeParse(value);
  return parsed.success ? parsed.data : loginPageDefaults;
}

export const loginPageDefaults: LoginPageSettings = {
  version: 0,
  slides: [
    {
      id: "faster",
      image: "/login/dusk-house.svg",
      title: { en: "Sign in Faster", km: "ចូលបានលឿនជាងមុន" },
      description: {
        en: "Access your account and continue where you left off.",
        km: "ចូលគណនីរបស់អ្នក ហើយបន្តការងារពីកន្លែងដែលអ្នកបានឈប់។",
      },
      enabled: true,
      showOn: "signin",
    },
    {
      id: "organized",
      image: "/login/evening-homes.svg",
      title: { en: "Every Room in View", km: "មើលឃើញគ្រប់បន្ទប់" },
      description: {
        en: "See rooms, tenants and contracts in one place.",
        km: "មើលបន្ទប់ អ្នកជួល និងកិច្ចសន្យានៅកន្លែងតែមួយ។",
      },
      enabled: true,
      showOn: "both",
    },
    {
      id: "billing",
      image: "/login/morning-terrace.svg",
      title: { en: "Billing Made Simple", km: "គិតវិក្កយបត្រកាន់តែងាយ" },
      description: {
        en: "Prepare monthly invoices and follow each payment.",
        km: "រៀបចំវិក្កយបត្រប្រចាំខែ និងតាមដានការទូទាត់នីមួយៗ។",
      },
      enabled: true,
      showOn: "both",
    },
  ],
  autoplaySeconds: 5,
  transitionMs: 800,
  logo: null,
  logoLight: null,
  heading: { en: "Welcome Back", km: "សូមស្វាគមន៍" },
  subtitle: { en: "Sign in to your account", km: "ចូលគណនីរបស់អ្នក" },
  colors: { primary: "#702a17", background: "#ecdfda", panel: "#faf6f5" },
  showGoogle: true,
  showApple: true,
};
