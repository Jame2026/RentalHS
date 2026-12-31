"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import {
  homepageDefaults,
  maxHomepageImageBytes,
  type HomepageAdmin,
  type HomepageSettings,
} from "@/shared/schemas/homepage.schema";
import { Alert } from "@/frontend/components/ui/Alert";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";
import { SummitHome } from "@/frontend/features/summit/SummitHome";

function cloneSettings(s: HomepageSettings): HomepageSettings {
  return {
    ...s,
    services: s.services.map((item) => ({ ...item })),
  };
}

export function HomepageEditor({ initial }: { initial: HomepageAdmin }) {
  const t = useTranslations();
  const locale = useLocale();
  const km = locale === "km";

  const [savedSnapshot, setSavedSnapshot] = useState<HomepageSettings>(() =>
    cloneSettings(initial),
  );
  const [form, setForm] = useState<HomepageSettings>(() =>
    cloneSettings(initial),
  );
  const [previewMode, setPreviewMode] = useState<"desktop" | "mobile">(
    "desktop",
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [previewBroken, setPreviewBroken] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const isDirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(savedSnapshot),
    [form, savedSnapshot],
  );

  function updateService(
    index: number,
    field: "title" | "description",
    value: string,
  ) {
    setForm((prev) => ({
      ...prev,
      services: prev.services.map((item, i) =>
        i === index ? { ...item, [field]: value } : item,
      ),
    }));
  }

  async function uploadHeroImage(file: File | undefined) {
    if (!file) return;
    if (file.size > maxHomepageImageBytes) {
      setError(
        km
          ? "រូបភាពធំពេក។ អតិបរមា 5 MB (JPG, PNG, ឬ WebP)។"
          : "Image is too large. Maximum size is 5 MB (JPG, PNG, or WebP).",
      );
      return;
    }
    setUploading(true);
    setNotice(null);
    setError(null);
    try {
      const response = await fetch("/api/v1/homepage/images", {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!response.ok) {
        setError(
          km
            ? "មិនអាចបញ្ចូលរូបភាពបានទេ។ សូមប្រើ JPG, PNG ឬ WebP (មិនលើស 5 MB)។"
            : "Could not upload image. Please use JPG, PNG, or WebP (max 5 MB).",
        );
        return;
      }
      const { image } = (await response.json()) as { image: string };
      setForm((prev) => ({ ...prev, heroImage: image }));
      setPreviewBroken(false);
      setNotice(
        km
          ? "បានបញ្ចូលរូបភាព។ ចុច រក្សាទុក និងផ្សព្វផ្សាយ។"
          : "Image uploaded. Click Save and publish to update the live site.",
      );
    } catch {
      setError(
        km
          ? "មានបញ្ហាក្នុងការតភ្ជាប់។ សូមព្យាយាមម្តងទៀត។"
          : "Connection error. Please try again.",
      );
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragOver(false);
    if (initial.sample || uploading) return;
    uploadHeroImage(event.dataTransfer.files?.[0]);
  }

  async function save(event?: React.FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setSaving(true);
    setNotice(null);
    setError(null);
    try {
      const response = await fetch("/api/v1/homepage/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!response.ok) {
        setError(
          km
            ? "មិនអាចរក្សាទុកបានទេ។ សូមពិនិត្យតម្លៃ និងតំណរូបភាព។"
            : "Could not save homepage settings. Check required fields and URLs.",
        );
        return;
      }
      const saved = (await response.json()) as HomepageAdmin;
      const next = cloneSettings(saved);
      setForm(next);
      setSavedSnapshot(next);
      setNotice(
        saved.sample
          ? km
            ? "របៀបសាកល្បង៖ ការផ្លាស់ប្តូរមិនត្រូវបានរក្សាទុកទេ។"
            : "Demo mode: changes were not persisted."
          : km
            ? "បានរក្សាទុក និងផ្សព្វផ្សាយទំព័រដើម។"
            : "Homepage saved and published.",
      );
    } catch {
      setError(
        km
          ? "មានបញ្ហាក្នុងការតភ្ជាប់។ សូមព្យាយាមម្តងទៀត។"
          : "Connection error. Please try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  function discardChanges() {
    setForm(cloneSettings(savedSnapshot));
    setPreviewBroken(false);
    setNotice(null);
    setError(null);
  }

  return (
    <div className="grid gap-5">
      {/* Top bar mirroring Login Page Customization */}
      <div className="grid gap-3">
        <Link
          href={`/${locale}/settings`}
          className="inline-flex w-fit items-center gap-1.5 text-sm text-secondary-text hover:text-base-content"
        >
          ← {km ? "ការកំណត់" : "Settings"}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold khmer-safe">{t("hpTitle")}</h1>
            <p className="mt-1 text-sm text-secondary-text khmer-safe">
              {t("hpHint")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/${locale}/summit`}
              target="_blank"
              className="btn border-base-300 bg-base-100"
            >
              {km ? "មើលទំព័រដើម" : "Open live"} ↗
            </Link>
            <button
              type="button"
              className="btn bg-base-200 border-base-300"
              disabled={!isDirty || saving}
              onClick={discardChanges}
            >
              {km ? "បោះបង់ការផ្លាស់ប្តូរ" : "Discard changes"}
            </button>
            <button
              type="submit"
              form="homepage-settings-form"
              className="btn btn-primary"
              disabled={!isDirty || saving}
            >
              {saving
                ? km
                  ? "កំពុងរក្សាទុក..."
                  : "Saving..."
                : km
                  ? "រក្សាទុក និងផ្សព្វផ្សាយ"
                  : "Save and publish"}
            </button>
          </div>
        </div>
      </div>

      {initial.sample && (
        <Alert>
          {km
            ? "អ្នកកំពុងមើលរបៀបសាកល្បង។ ការរក្សាទុកនឹងមិនផ្លាស់ប្តូរទិន្នន័យពិតទេ។"
            : "Demo mode is active. Changes will not be saved to the database."}
        </Alert>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-sm text-success-text"
        >
          {notice}
        </div>
      )}
      {error && <Alert>{error}</Alert>}

      {/* Two-column editor + sticky Live Preview */}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* Left column: Editor cards */}
        <form id="homepage-settings-form" onSubmit={save} className="grid gap-5">
          <section className="panel grid gap-4 p-5">
            <h2 className="text-base font-semibold">
              {km ? "ផ្ទាំងរូបភាព Hero" : "Hero Banner"}
            </h2>

            {/* Dropzone beside thumbnail, matching Login Page editor */}
            <div className="grid items-center gap-3 sm:grid-cols-[140px_minmax(0,1fr)]">
              <div className="h-[88px] w-full overflow-hidden rounded-lg border border-base-300 bg-base-200">
                {form.heroImage && !previewBroken ? (
                  // eslint-disable-next-line @next/next/no-img-element -- Admin hero thumbnail preview
                  <img
                    src={form.heroImage}
                    alt={km ? "រូបភាព Hero" : "Hero thumbnail"}
                    className="h-full w-full object-cover"
                    onError={() => setPreviewBroken(true)}
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs text-secondary-text">
                    {km ? "គ្មានរូបភាព" : "No image"}
                  </div>
                )}
              </div>

              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                onClick={() => {
                  if (!initial.sample && !uploading) {
                    fileInputRef.current?.click();
                  }
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(event) => {
                  if (
                    (event.key === "Enter" || event.key === " ") &&
                    !initial.sample &&
                    !uploading
                  ) {
                    event.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`flex h-[88px] cursor-pointer items-center justify-center rounded-lg border border-dashed px-4 text-center text-sm transition ${
                  dragOver
                    ? "border-primary bg-primary/5"
                    : "border-base-300 hover:border-primary"
                } ${initial.sample || uploading ? "opacity-60" : ""}`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => uploadHeroImage(e.target.files?.[0])}
                />
                <span>
                  {uploading
                    ? km
                      ? "កំពុងបញ្ចូលរូបភាព..."
                      : "Uploading picture..."
                    : km
                      ? "ទម្លាក់រូបភាពនៅទីនេះ ឬចុចជ្រើសរើសឯកសារ"
                      : "Drop a picture here or choose a file"}
                </span>
              </div>
            </div>

            <FormField
              label={
                km
                  ? "ឬអាសយដ្ឋានរូបភាព"
                  : "Or picture address"
              }
            >
              {({ id }) => (
                <div className="grid gap-1">
                  <Input
                    id={id}
                    required
                    value={form.heroImage}
                    placeholder="https:// or /images/hero.jpg"
                    onChange={(e) => {
                      setForm({ ...form, heroImage: e.target.value });
                      setPreviewBroken(false);
                    }}
                  />
                  <span className="text-xs text-secondary-text">
                    {km
                      ? "JPG, PNG ឬ WebP (អតិបរមា 5 MB) ឬតំណ https://"
                      : "JPG, PNG, or WebP (max 5 MB), or a local/https path."}
                  </span>
                </div>
              )}
            </FormField>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label={km ? "ចំណងជើងបន្ទាត់ទី ១" : "Heading line 1"}>
                {({ id }) => (
                  <Input
                    id={id}
                    required
                    value={form.heroTitleLine1}
                    onChange={(e) =>
                      setForm({ ...form, heroTitleLine1: e.target.value })
                    }
                  />
                )}
              </FormField>
              <FormField
                label={
                  km ? "ចំណងជើងបន្ទាត់ទី ២ (ពណ៌មាស)" : "Heading line 2 (gold)"
                }
              >
                {({ id }) => (
                  <Input
                    id={id}
                    required
                    value={form.heroTitleLine2}
                    onChange={(e) =>
                      setForm({ ...form, heroTitleLine2: e.target.value })
                    }
                  />
                )}
              </FormField>
            </div>
            <FormField label={km ? "អត្ថបទពិពណ៌នា" : "Subtitle"}>
              {({ id }) => (
                <textarea
                  id={id}
                  required
                  rows={2}
                  className="textarea textarea-bordered w-full"
                  value={form.heroSubtitle}
                  onChange={(e) =>
                    setForm({ ...form, heroSubtitle: e.target.value })
                  }
                />
              )}
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label={km ? "អត្ថបទប៊ូតុង Hero" : "Hero button label"}>
                {({ id }) => (
                  <Input
                    id={id}
                    required
                    value={form.heroCtaLabel}
                    onChange={(e) =>
                      setForm({ ...form, heroCtaLabel: e.target.value })
                    }
                  />
                )}
              </FormField>
              <FormField label={km ? "អត្ថបទប៊ូតុងស្វែងរក" : "Search button label"}>
                {({ id }) => (
                  <Input
                    id={id}
                    required
                    value={form.searchButtonLabel}
                    onChange={(e) =>
                      setForm({ ...form, searchButtonLabel: e.target.value })
                    }
                  />
                )}
              </FormField>
            </div>
          </section>

          <section className="panel grid gap-4 p-5">
            <h2 className="text-base font-semibold">
              {km ? "បញ្ជីបន្ទប់ជួល និងតំណ" : "Listings & Navigation"}
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label={km ? "ចំណងជើងបញ្ជី" : "Popular section heading"}>
                {({ id }) => (
                  <Input
                    id={id}
                    required
                    value={form.popularTitle}
                    onChange={(e) =>
                      setForm({ ...form, popularTitle: e.target.value })
                    }
                  />
                )}
              </FormField>
              <FormField
                label={km ? "អត្ថបទប៊ូតុងមើលទាំងអស់" : "View all button label"}
              >
                {({ id }) => (
                  <Input
                    id={id}
                    required
                    value={form.viewAllLabel}
                    onChange={(e) =>
                      setForm({ ...form, viewAllLabel: e.target.value })
                    }
                  />
                )}
              </FormField>
            </div>
            <FormField
              label={
                km ? "តំណប៊ូតុង List Your Property" : "List Your Property link"
              }
            >
              {({ id }) => (
                <Input
                  id={id}
                  required
                  value={form.listPropertyHref}
                  onChange={(e) =>
                    setForm({ ...form, listPropertyHref: e.target.value })
                  }
                />
              )}
            </FormField>
            <label className="flex cursor-pointer items-center gap-3 text-sm">
              <input
                type="checkbox"
                className="checkbox checkbox-primary"
                checked={form.useLiveListings}
                onChange={(e) =>
                  setForm({ ...form, useLiveListings: e.target.checked })
                }
              />
              <span>
                {km
                  ? "បង្ហាញបន្ទប់ទំនេរដែលបានផ្សព្វផ្សាយពីប្រព័ន្ធ (ប្រើបញ្ជីគំរូបើមិនទាន់មាន)"
                  : "Show published vacant rooms from the database (falls back to sample cards when empty)"}
              </span>
            </label>
          </section>

          <section className="panel grid gap-4 p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">
                {km ? "សេវាកម្មទាំង ៤" : "Services Strip (4 items)"}
              </h2>
              <button
                type="button"
                className="btn btn-xs btn-ghost"
                onClick={() => {
                  setForm({ ...homepageDefaults, version: form.version });
                  setPreviewBroken(false);
                }}
              >
                {km ? "កំណត់ឡើងវិញ" : "Reset defaults"}
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {form.services.map((service, index) => (
                <div
                  key={index}
                  className="grid gap-2.5 rounded-lg border border-base-300 p-3.5"
                >
                  <FormField label={`${km ? "ចំណងជើង" : "Title"} ${index + 1}`}>
                    {({ id }) => (
                      <Input
                        id={id}
                        required
                        value={service.title}
                        onChange={(e) =>
                          updateService(index, "title", e.target.value)
                        }
                      />
                    )}
                  </FormField>
                  <FormField label={km ? "ពិពណ៌នា" : "Description"}>
                    {({ id }) => (
                      <Input
                        id={id}
                        required
                        value={service.description}
                        onChange={(e) =>
                          updateService(index, "description", e.target.value)
                        }
                      />
                    )}
                  </FormField>
                </div>
              ))}
            </div>
          </section>
        </form>

        {/* Right column: Sticky Live Preview matching Login Page Customization */}
        <aside className="grid gap-3 xl:sticky xl:top-20">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold">
              {km ? "មើលជាមុនផ្ទាល់" : "Live preview"}
            </h2>
            <div className="inline-flex overflow-hidden rounded-lg border border-base-300 bg-base-100">
              <button
                type="button"
                onClick={() => setPreviewMode("desktop")}
                className={`px-3.5 py-1.5 text-sm font-medium transition ${
                  previewMode === "desktop"
                    ? "bg-primary text-primary-content"
                    : "text-base-content hover:bg-base-200"
                }`}
              >
                {km ? "កុំព្យូទ័រ" : "Desktop"}
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode("mobile")}
                className={`px-3.5 py-1.5 text-sm font-medium transition ${
                  previewMode === "mobile"
                    ? "bg-primary text-primary-content"
                    : "text-base-content hover:bg-base-200"
                }`}
              >
                {km ? "ទូរស័ព្ទ" : "Mobile"}
              </button>
            </div>
          </div>

          <div className="panel overflow-hidden bg-base-200/60 p-4">
            {previewMode === "desktop" ? (
              <div className="overflow-hidden rounded-xl border border-base-300 bg-white shadow-sm">
                <div className="relative h-[560px] w-full overflow-y-auto">
                  <div className="w-[1280px] origin-top-left scale-[0.46] sm:scale-[0.5] md:scale-[0.52] lg:scale-[0.56] xl:scale-[0.44] 2xl:scale-[0.5]">
                    <div className="pointer-events-none select-none">
                      <SummitHome settings={form} />
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mx-auto w-[320px] overflow-hidden rounded-2xl border-4 border-[#0B1A2E]/80 bg-white shadow-md">
                <div className="h-[580px] w-full overflow-y-auto">
                  <div className="pointer-events-none select-none">
                    <SummitHome settings={form} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
