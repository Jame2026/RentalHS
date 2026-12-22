import { test, expect } from "playwright/test";
test("settings export, validation and import", async ({ request }) => {
  const exportRes = await request.get("/api/properties/demo/export");
  expect(exportRes.status()).toBe(200);
  expect(exportRes.headers()["content-disposition"]).toContain(
    "RHMS-Property-v4.xlsx",
  );
  const upload = (buffer: Buffer) =>
    request.post("/api/properties/import", {
      multipart: {
        file: {
          name: "property.xlsx",
          mimeType:
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          buffer,
        },
      },
    });
  const imported = await upload(await exportRes.body());
  expect(imported.status()).toBe(200);
  expect(await imported.json()).toMatchObject({ sample: true });
  const template = await request.get("/api/properties/template");
  const invalid = await upload(await template.body());
  expect(invalid.status()).toBe(422);
  expect((await invalid.json()).errors).toContainEqual(
    expect.objectContaining({
      key: "name",
      row: expect.any(Number),
      cell: expect.any(String),
    }),
  );
  expect((await upload(Buffer.from("invalid"))).status()).toBe(400);
  const { id, version, ...record } = await (
    await request.get("/api/properties/demo")
  ).json();
  expect(record.amenities.wifi).toBe(true);
  expect(record.billing.accountNumber).toBe("000 123 456");
  expect(
    (
      await request.patch("/api/properties/" + id, {
        data: { ...record, version },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await request.post("/api/properties", {
        data: { ...record, floors: 101 },
      })
    ).status(),
  ).toBe(422);
});
