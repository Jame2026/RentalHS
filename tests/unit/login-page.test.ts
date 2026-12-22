import assert from "node:assert/strict";
import { describe, test } from "vitest";
import { credentialsSchema } from "../../src/shared/schemas/auth.schema";
import {
  contrast,
  enabledSlides,
  localized,
  loginPageDefaults,
  loginPageSchema,
  readLoginPage,
  slidesFor,
  uploadedImageId,
} from "../../src/shared/schemas/login-page.schema";
import { vouchedEmail } from "../../src/backend/modules/auth/social.service";
import { imageType } from "../../src/backend/modules/files/file.service";
import { moveSlide } from "../../src/frontend/features/settings/login-page/SlideList";
import { findProblems } from "../../src/frontend/features/settings/login-page/saveLoginPage";

const settings = () => structuredClone(loginPageDefaults);
const withImage = (image: string) => {
  const value = settings();
  value.slides[0].image = image;
  return loginPageSchema.safeParse(value).success;
};
const uuid = "0b7f6d0e-1c2d-4e3f-8a9b-0123456789ab";

describe("login page settings", () => {
  test("the defaults are valid and also replace unreadable data", () => {
    assert.ok(loginPageSchema.safeParse(settings()).success);
    assert.equal(readLoginPage(undefined), loginPageDefaults);
    assert.equal(readLoginPage({ version: 3 }), loginPageDefaults);
  });
  test("each page needs a slide, and older settings show on both", () => {
    const value = settings();
    assert.equal(slidesFor(value, "signin").length, 3);
    assert.equal(slidesFor(value, "signup").length, 2);
    for (const slide of value.slides) slide.showOn = "signin";
    assert.ok(!loginPageSchema.safeParse(value).success);
    const old = settings().slides.map((slide) => ({
      ...slide,
      showOn: undefined,
    }));
    const parsed = loginPageSchema.parse({ ...settings(), slides: old });
    assert.ok(parsed.slides.every((slide) => slide.showOn === "both"));
  });
  test("accepts built-in, uploaded and https pictures only", () => {
    const upload = "/api/v1/login-page/images/" + uuid;
    assert.equal(uploadedImageId(upload), uuid);
    for (const image of ["/login/fallback.svg", upload, "https://x.test/a.jpg"])
      assert.ok(withImage(image), image);
    for (const image of [
      "",
      "http://x.test/a.jpg",
      "javascript:alert(1)",
      "data:image/svg+xml,<svg/>",
      "blob:https://x.test/1",
      "https://user:pass@x.test/a.jpg",
      "/api/v1/login-page/images/../../users",
      "/login/../secret.png",
    ])
      assert.ok(!withImage(image), image);
  });
  test("needs an enabled slide and unique IDs", () => {
    const off = settings();
    off.slides.forEach((slide) => (slide.enabled = false));
    assert.deepEqual(findProblems(off), ["slides"]);
    const twice = settings();
    twice.slides[1].id = twice.slides[0].id;
    assert.deepEqual(findProblems(twice), ["slides"]);
  });
  test("names the fields that need attention", () => {
    const value = settings();
    value.slides[1].title.en = " ";
    value.autoplaySeconds = 1;
    // A picture waiting for upload is not a problem.
    value.slides[0].image = "blob:http://localhost/1";
    assert.deepEqual(findProblems(value), [
      "slides.1.title.en",
      "autoplaySeconds",
    ]);
  });
  test("refuses colors that make text unreadable", () => {
    assert.ok(Math.abs(contrast("#000000", "#ffffff") - 21) < 0.01);
    const pale = settings();
    pale.colors.primary = "#ffe08a";
    assert.deepEqual(findProblems(pale), ["colors.primary"]);
    const dark = settings();
    dark.colors.panel = "#222222";
    assert.deepEqual(findProblems(dark), ["colors.panel"]);
  });
  test("reorders, filters and localizes slides", () => {
    const { slides } = settings();
    assert.deepEqual(
      moveSlide(slides, 2, 0).map((slide) => slide.id),
      ["billing", "faster", "organized"],
    );
    slides[0].enabled = false;
    assert.equal(enabledSlides({ ...settings(), slides }).length, 2);
    assert.equal(localized({ en: "Hi", km: "" }, "km"), "Hi");
    assert.equal(localized({ en: "Hi", km: "សួស្ដី" }, "km"), "សួស្ដី");
  });
  test("reads the real picture type and refuses SVG", () => {
    const bytes = (text: string) => Buffer.from(text, "latin1");
    assert.equal(imageType(bytes("\xff\xd8\xff\xe0")), "image/jpeg");
    assert.equal(imageType(bytes("\x89PNG\r\n\x1a\n")), "image/png");
    assert.equal(imageType(bytes("RIFF0000WEBPVP8 ")), "image/webp");
    assert.equal(imageType(bytes("<svg onload=alert(1)>")), null);
    assert.equal(imageType(bytes("RIFF0000WAVEfmt ")), null);
  });
});

describe("sign-in input", () => {
  test("remember me is off unless chosen", () => {
    const input = { email: "A@Example.test", password: "secret1" };
    assert.equal(credentialsSchema.parse(input).remember, false);
    for (const remember of [true, "true"])
      assert.ok(credentialsSchema.parse({ ...input, remember }).remember);
    assert.ok(
      !credentialsSchema.parse({ ...input, remember: "false" }).remember,
    );
  });
  test("trusts only addresses the provider vouches for", () => {
    const profile = (email: string, more = {}) => ({
      email,
      email_verified: true,
      ...more,
    });
    assert.equal(vouchedEmail("google", profile("A@gmail.com")), "a@gmail.com");
    assert.equal(vouchedEmail("google", profile("a@corp.test")), null);
    assert.equal(
      vouchedEmail("google", profile("a@corp.test", { hd: "corp.test" })),
      "a@corp.test",
    );
    assert.equal(vouchedEmail("apple", profile("a@corp.test")), "a@corp.test");
    assert.equal(
      vouchedEmail("apple", { email: "a@corp.test", email_verified: false }),
      null,
    );
    assert.equal(vouchedEmail("google", undefined), null);
  });
});
