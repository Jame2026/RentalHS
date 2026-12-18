import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { test } from "vitest";
import { sections } from "../../../src/i18n/messages.ts";

function readSection(lang: string, section: string): Record<string, string> {
  const path = new URL(
    `../../../messages/${lang}/${section}.json`,
    import.meta.url,
  );
  return JSON.parse(readFileSync(path, "utf8"));
}

test("both locales have exactly the sections loaded by next-intl", () => {
  for (const lang of ["en", "km"]) {
    const dir = new URL(`../../../messages/${lang}/`, import.meta.url);
    assert.deepEqual(
      readdirSync(dir).sort(),
      sections.map((section) => section + ".json").sort(),
    );
  }
});

test("keys are unique across sections and translations share placeholders", () => {
  const seen = new Set<string>();
  const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const section of sections) {
    const en = readSection("en", section);
    const km = readSection("km", section);
    assert.deepEqual(Object.keys(km).sort(), Object.keys(en).sort(), section);
    for (const key of Object.keys(en)) {
      assert.ok(!seen.has(key), "Duplicate key " + key);
      seen.add(key);
      assert.ok(en[key].trim() && km[key].trim(), key);
      assert.deepEqual(placeholders(km[key]), placeholders(en[key]), key);
    }
  }
});
