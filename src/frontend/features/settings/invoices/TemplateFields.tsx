"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import { useId, useLayoutEffect, useRef, useState } from "react";
import {
  invoiceTemplateSchema,
  invoiceTitles,
  type InvoiceTemplate,
} from "@/shared/schemas/invoice-settings";

const fields = invoiceTemplateSchema.shape;
const section = "min-w-0 rounded-box border border-base-300 bg-base-100 p-4";
const grid = "grid min-w-0 gap-4 @md:grid-cols-2";
const label = "grid min-w-0 content-start gap-1.5 font-medium";

async function normalizeImage(file: File) {
  if (!["image/png", "image/jpeg"].includes(file.type)) throw new Error();
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error();
    // Keep PNG transparency and redraw from the original on each size reduction.
    const longest = Math.max(bitmap.width, bitmap.height);
    for (
      let size = Math.min(longest, 1024);
      size >= 1;
      size = Math.floor(size * 0.75)
    ) {
      canvas.width = Math.max(1, Math.round((bitmap.width * size) / longest));
      canvas.height = Math.max(1, Math.round((bitmap.height * size) / longest));
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL(file.type, 0.9);
      if (fields.logo.safeParse(url).success) return url;
    }
    throw new Error();
  } finally {
    bitmap.close();
  }
}

function ImageField({
  title,
  value,
  onChange,
}: {
  title: string;
  value: string;
  onChange: (url: string) => void;
}) {
  const t = useTranslations();
  const id = useId();
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");
  // Keep edits made during decoding and discard results after a template switch.
  const commit = useRef<typeof onChange | null>(null);
  useLayoutEffect(() => {
    commit.current = onChange;
    return () => {
      commit.current = null;
    };
  }, [onChange]);

  async function upload(file: File) {
    setStatus("busy");
    try {
      const url = await normalizeImage(file);
      commit.current?.(url);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="grid min-w-0 gap-2">
      <label className={label}>
        {title}
        <input
          className="file-input w-full min-w-0"
          type="file"
          accept="image/png,image/jpeg"
          aria-describedby={id}
          aria-invalid={status === "error"}
          disabled={status === "busy"}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void upload(file);
          }}
        />
      </label>
      <span
        id={id}
        role="status"
        className={
          status === "error"
            ? "text-sm text-error"
            : "text-sm text-base-content/70"
        }
      >
        {status === "error"
          ? t("ifImageError")
          : status === "busy"
            ? t("ifProcessing")
            : t("ifImageHint")}
      </span>
      {value && (
        <div className="flex flex-wrap items-center gap-3">
          <Image
            src={value}
            alt={title}
            width={96}
            height={96}
            unoptimized
            className="size-24 rounded-lg border border-base-300 bg-white object-contain p-1"
          />
          <button
            type="button"
            className="btn btn-sm btn-outline"
            disabled={status === "busy"}
            onClick={() => {
              setStatus("idle");
              onChange("");
            }}
          >
            {t("ifRemove", { image: title })}
          </button>
        </div>
      )}
    </div>
  );
}

type Props = {
  template: InvoiceTemplate;
  onChange: (next: InvoiceTemplate) => void;
};

type TextKey = Exclude<
  keyof InvoiceTemplate,
  | "id"
  | "purpose"
  | "isDefault"
  | "logo"
  | "qr"
  | "payment"
  | "language"
  | "layout"
  | `show${string}`
>;

export function TemplateFields({ template, onChange }: Props) {
  const t = useTranslations();
  const [title, titleKm] = invoiceTitles[template.purpose];
  const showEn = template.language !== "km";
  const showKm = template.language !== "en";
  function update(patch: Partial<InvoiceTemplate>) {
    onChange({ ...template, ...patch });
  }

  function text(key: TextKey, caption: string, placeholder?: string) {
    const props = {
      value: template[key],
      placeholder,
      required: key === "name",
      maxLength: fields[key].maxLength ?? undefined,
      lang: key.endsWith("Km") ? "km" : undefined,
    };
    const multiline =
      key === "address" || key === "notes" || key === "paymentNote";
    return (
      <label className={`${label} ${multiline ? "@md:col-span-2" : ""}`}>
        {caption}
        {multiline ? (
          <textarea
            {...props}
            rows={key === "address" ? 2 : 3}
            className="textarea w-full min-w-0 font-normal"
            onChange={(e) => update({ [key]: e.target.value })}
          />
        ) : (
          <input
            {...props}
            className="input w-full min-w-0 font-normal"
            onChange={(e) => update({ [key]: e.target.value })}
          />
        )}
      </label>
    );
  }

  function select<K extends "layout" | "language" | "payment">(
    key: K,
    caption: string,
    options: Record<InvoiceTemplate[K], string>,
  ) {
    return (
      <label className={label}>
        {caption}
        <select
          className="select w-full min-w-0 font-normal"
          value={template[key]}
          onChange={(e) => update({ [key]: fields[key].parse(e.target.value) })}
        >
          {Object.keys(options).map((value) => (
            <option key={value} value={value}>
              {options[value as InvoiceTemplate[K]]}
            </option>
          ))}
        </select>
      </label>
    );
  }

  function toggle(
    key: Extract<keyof InvoiceTemplate, `show${string}`>,
    caption: string,
  ) {
    return (
      <label className="flex cursor-pointer items-center gap-3 py-1">
        <input
          type="checkbox"
          className="toggle toggle-primary shrink-0"
          checked={template[key]}
          onChange={(e) => update({ [key]: e.target.checked })}
        />
        {caption}
      </label>
    );
  }

  return (
    <div className="@container grid min-w-0 gap-4">
      <fieldset className={section}>
        <legend className="px-2 font-semibold">{t("ifBasics")}</legend>
        <div className={grid}>
          <div className="@md:col-span-2">{text("name", t("ifName"))}</div>
          <fieldset className="grid min-w-0 content-start gap-1.5 @md:col-span-2">
            <legend className="font-medium">{t("ifLayout")}</legend>
            <div className="flex flex-wrap gap-2" role="group">
              {(
                [
                  ["classic", t("ifClassic")],
                  ["classic-blue", t("ifClassicBlue")],
                  ["traditional", t("ifTraditional")],
                  ["compact", t("ifCompact")],
                  ["minimal", t("ifMinimal")],
                ] as const
              ).map(([value, caption]) => {
                const selected = template.layout === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    className={`btn btn-sm ${
                      selected
                        ? "btn-primary"
                        : "btn-outline border-base-300 font-normal"
                    }`}
                    onClick={() => update({ layout: value })}
                  >
                    {caption}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="@md:col-span-2">
            {select("language", t("ifLanguage"), {
              tenant: t("ifTenant"),
              en: t("ifEnglish"),
              km: t("ifKhmer"),
              both: t("ifBoth"),
            })}
          </div>
        </div>
      </fieldset>
      <fieldset className={section}>
        <legend className="px-2 font-semibold">{t("ifHeader")}</legend>
        <div className={grid}>
          {showEn && text("title", t("ifTitle"), title)}
          {showKm && text("titleKm", t("ifTitleKm"), titleKm)}
          {showEn && text("business", t("ifBusiness"))}
          {showKm && text("businessKm", t("ifBusinessKm"))}
          {text("address", t("ifAddress"))}
          {text("contact", t("ifContact"))}
          <ImageField
            key={template.id}
            title={t("ifLogo")}
            value={template.logo}
            onChange={(logo) => update({ logo })}
          />
        </div>
      </fieldset>
      <fieldset className={section}>
        <legend className="px-2 font-semibold">{t("ifPayment")}</legend>
        <div className={grid}>
          {select("payment", t("ifSource"), {
            property: t("ifProperty"),
            custom: t("ifCustom"),
            none: t("ifNone"),
          })}
          {template.payment === "custom" && (
            <>
              {text("bankName", t("ifBank"))}
              {text("accountName", t("ifHolder"))}
              {text("accountNumber", t("ifAccount"))}
              <div className="@md:col-span-2">
                <ImageField
                  key={template.id}
                  title={t("ifQr")}
                  value={template.qr}
                  onChange={(qr) => update({ qr })}
                />
              </div>
              {text("paymentNote", t("ifPaymentNote"))}
            </>
          )}
        </div>
      </fieldset>
      <fieldset className={section}>
        <legend className="px-2 font-semibold">{t("ifDisplay")}</legend>
        <div className={grid}>
          {toggle("showContact", t("ifShowContact"))}
          {toggle("showConversion", t("ifConversion"))}
          {toggle("showReadings", t("ifReadings"))}
          {toggle("showSignatures", t("ifSignatures"))}
          {text("notes", t("ifNotes"))}
          <div className="@md:col-span-2">
            {toggle("showThanks", t("ifShowThanks"))}
          </div>
          {template.showThanks && (
            <>
              {showEn && text("thanks", t("ifThanks"))}
              {showKm && text("thanksKm", t("ifThanksKm"))}
            </>
          )}
        </div>
      </fieldset>
    </div>
  );
}
