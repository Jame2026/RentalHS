import { test, expect } from "../setup/browser";

const signedOut = "http://127.0.0.1:3148";

test("signed-out owners see every sign-in option and recovery", async ({
  page,
}) => {
  await page.goto(signedOut + "/en/dashboard");
  await expect(page).toHaveURL(/\/en\/login$/);
  await expect(
    page.getByRole("heading", { name: "Welcome Back" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign in with GitHub" }),
  ).toBeVisible();
  // Neither provider has credentials here, so the button explains itself.
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByRole("status")).toContainText("not set up yet");
  await expect(
    page.getByRole("button", { name: "Continue with Apple" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Sign Up" }).click();
  await expect(page).toHaveURL(/\/en\/register$/);
  // This server has no email, so sign-up is closed.
  await expect(page.getByText("Sign-up is not available yet")).toBeVisible();
  await page.getByRole("link", { name: "Log In" }).click();
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(
    page.getByRole("link", { name: "Reset your GitHub password" }),
  ).toHaveAttribute("href", "https://github.com/password_reset");
});

test("the password can be shown and hidden", async ({ page }) => {
  await page.goto(signedOut + "/en/login", { waitUntil: "networkidle" });
  const password = page.getByLabel("Password", { exact: true });
  const toggle = page.getByRole("button", { name: "Show password" });
  await password.fill("synthetic");
  await expect(password).toHaveAttribute("type", "password");
  await toggle.click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(password).toHaveAttribute("type", "password");
});

test("slides change by themselves, by indicator and by swipe", async ({
  page,
}) => {
  await page.clock.install();
  await page.goto(signedOut + "/en/login", { waitUntil: "networkidle" });
  const carousel = page.getByRole("region", { name: "Highlights" });
  const title = carousel.getByRole("heading");
  await expect(title).toHaveText("Sign in Faster");
  await page.clock.runFor(5100);
  await expect(title).toHaveText("Every Room in View");
  await carousel.getByRole("button", { name: "Show slide 3" }).click();
  await expect(title).toHaveText("Billing Made Simple");
  // The pointer rests on the carousel, so it waits.
  await page.clock.runFor(20_000);
  await expect(title).toHaveText("Billing Made Simple");
  // Scrolls there first: the pointer cannot press outside the window.
  await carousel.hover({ position: { x: 60, y: 60 } });
  const box = (await carousel.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(box.x + 200, box.y + 60);
  await page.mouse.up();
  await expect(title).toHaveText("Every Room in View");
});

test("reduced motion stops the slideshow", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.install();
  await page.goto(signedOut + "/en/login", { waitUntil: "networkidle" });
  await page.clock.runFor(20_000);
  await expect(page.getByRole("region").getByRole("heading")).toHaveText(
    "Sign in Faster",
  );
});

test("a picture that fails to load is replaced", async ({ page }) => {
  await page.route("**/login/dusk-house.svg", (route) => route.abort());
  await page.goto(signedOut + "/en/login");
  await expect(
    page.locator('section img[src="/login/fallback.svg"]'),
  ).toBeVisible();
});

test("the login page never scrolls sideways", async ({ page }) => {
  for (const locale of ["en", "km"])
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${signedOut}/${locale}/login`);
      const { scroll, client } = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(scroll, `${locale} ${width}`).toBe(client);
    }
});

test("refused social sign-ins return to the page in the visitor's language", async ({
  page,
}) => {
  await page.goto(signedOut + "/km/login");
  await page.goto(signedOut + "/login?error=AccessDenied&callbackUrl=//x.test");
  await expect(page).toHaveURL(signedOut + "/km/login?error=AccessDenied");
  await expect(page.getByRole("status")).toContainText("មិនអាចចូលបានទេ");
});

test("the editor previews changes before saving", async ({ page }) => {
  await page.goto("/en/settings");
  await page.getByRole("link", { name: "Login Page Customization" }).click();
  await expect(page.getByText("Changes are not saved")).toBeVisible();
  const preview = page.locator("[inert]");
  await page.getByLabel("Title (English)").first().fill("Hello Tenants");
  await expect(preview).toContainText("Hello Tenants");
  await page.getByLabel("Primary color").fill("#14532d");
  await expect(preview.getByText("Log In")).toHaveCSS(
    "background-color",
    "rgb(20, 83, 45)",
  );
  // Numbers are typed; a box can be emptied first.
  const transition = page.getByLabel("Transition (milliseconds)");
  await transition.fill("");
  await expect(transition).toHaveValue("");
  await transition.pressSequentially("1a200");
  await expect(transition).toHaveValue("1200");
  const seconds = page.getByLabel("Seconds per slide");
  await seconds.fill("12");
  await expect(seconds).not.toHaveAttribute("type", "number");
  // The first slide belongs to Sign in only.
  await page.getByRole("button", { name: "Sign up", exact: true }).click();
  await expect(preview).toContainText("Create your account");
  await expect(preview).not.toContainText("Hello Tenants");
  await page.getByLabel("Show on").first().selectOption("signup");
  await expect(preview).toContainText("Hello Tenants");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(preview).not.toContainText("Hello Tenants");
  await page.getByLabel("Show on").first().selectOption("both");
  const slides = page.getByRole("listitem", { name: /^Slide \d$/ });
  await expect(slides).toHaveCount(3);
  await page.getByRole("button", { name: "Move slide 1 down" }).click();
  await expect(slides.nth(1)).toContainText("Hello Tenants");
  await expect(preview).toContainText("Every Room in View");
  await page.getByRole("button", { name: "Remove slide 3" }).click();
  await expect(slides).toHaveCount(2);
  // Drag the open slide 2 above slide 1. It closes while it moves.
  await slides.nth(1).getByTitle("Drag to reorder").hover();
  await page.mouse.down();
  const target = (await slides.first().boundingBox())!;
  await page.mouse.move(target.x + 80, target.y + 10, { steps: 10 });
  await page.mouse.up();
  await expect(slides.first()).toContainText("Hello Tenants");
  await expect(slides.getByLabel("Title (English)")).toHaveCount(0);
  await page.getByLabel("Drop pictures here to add slides").setInputFiles([
    { name: "a.png", mimeType: "image/png", buffer: Buffer.from("x") },
    { name: "b.svg", mimeType: "image/svg+xml", buffer: Buffer.from("x") },
  ]);
  await expect(slides).toHaveCount(3);
  await expect(page.getByText("Use JPG, PNG or WebP")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save and publish" }),
  ).toBeDisabled();
});

test("demo home redirects and unknown locales show the error page", async ({
  page,
}) => {
  await page.goto("/en");
  await expect(page).toHaveURL(/\/en\/dashboard$/);
  await page.goto("/fr/dashboard");
  await expect(page.getByText(/404 ·/)).toBeVisible();
});
