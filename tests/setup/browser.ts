import { test as base, expect } from "playwright/test";
export const test = base.extend({
  page: async ({ page }, runTest) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await runTest(page);
    expect(errors).toEqual([]);
  },
});
export { expect };
