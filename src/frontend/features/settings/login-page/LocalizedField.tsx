"use client";
import { useTranslations } from "next-intl";
import type { LocalizedText } from "@/shared/schemas/login-page.schema";
import { FormField } from "@/frontend/components/ui/FormField";
import { Input } from "@/frontend/components/ui/Input";

/** One text in English and Khmer. */
export function LocalizedField({
  label,
  value,
  maxLength,
  invalid,
  onChange,
}: {
  label: string;
  value: LocalizedText;
  maxLength: number;
  invalid: boolean;
  onChange: (value: LocalizedText) => void;
}) {
  const t = useTranslations();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {(["en", "km"] as const).map((lang) => (
        <FormField
          key={lang}
          label={`${label} (${lang === "en" ? "English" : "ខ្មែរ"})`}
          error={lang === "en" && invalid && t("lpTextRequired")}
        >
          {(control) => (
            <Input
              lang={lang}
              value={value[lang]}
              maxLength={maxLength}
              onChange={(event) =>
                onChange({ ...value, [lang]: event.target.value })
              }
              {...control}
            />
          )}
        </FormField>
      ))}
    </div>
  );
}
